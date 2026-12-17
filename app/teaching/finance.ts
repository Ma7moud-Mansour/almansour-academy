import { timed } from "../performance.ts";
import { createHash } from "node:crypto";
import type { Tx } from "../campus/finance.ts";
import { field, integer, money, requireValue } from "../campus/rules.ts";
import { distribute, split, type Sale, type Cost } from "./money.ts";
type Body = Record<string, unknown>;
const ref = (v: unknown) => field(v, 120).toUpperCase();
export function month(v: unknown) {
  const period = field(v, 7);
  requireValue(/^20\d\d-(0[1-9]|1[012])$/.test(period), "Invalid month");
  return period;
}
export async function locked(tx: Tx, period: string) {
  await tx`select pg_advisory_xact_lock(664422)`;
  const [state] =
    await tx`select to_char(clock_timestamp() at time zone 'Africa/Cairo','YYYY-MM') current_month,
 exists(select from teaching_closings where period>=${period}) closed`;
  requireValue(!state.closed, "Closed month");
  return state.current_month;
}
type Prior = ReturnType<typeof split>;
export async function calculate(tx: Tx, period: string) {
  const current = await locked(tx, period);
  const costs = await tx<
    (Cost & { approver: number | null })[]
  >`select id,amount,category,scope,teacher,course,approver from teaching_open_costs where period=${period} and not void order by id`;
  const rows = await tx<
    (Sale & { prior: Prior | null; origin: string; terms: number })[]
  >`
 select t.receipt,t.course,t.terms,r.teacher,r.rate,r.shared,r.budget,o.due,h.refunded,o.discount,o.commission,t.funding,t.referral,
 f.fees,to_char(o.verified at time zone 'Africa/Cairo','YYYY-MM') origin,
 case when l.cash is not null then to_jsonb(l) end prior
 from teaching_sales t join campus_orders o on o.id=t.receipt join teaching_terms r on r.id=t.terms
 left join lateral (select coalesce(sum(amount),0)::int refunded from campus_refunds
 where order_id=t.receipt and to_char(created_at at time zone 'Africa/Cairo','YYYY-MM')<=${period}) h on true
 left join lateral (select sum(amount)::int fees from teaching_fees where receipt=t.receipt and
 (id=(select min(id) from teaching_fees where receipt=t.receipt) or to_char(created at time zone 'Africa/Cairo','YYYY-MM')<=${period})) f on true
 left join lateral (select sum(cash) cash,sum(fees) fees,sum(ambassador) ambassador,sum(expenses) expenses,sum(commission) commission,
 sum(subsidy) subsidy,sum(referral_shift) referral_shift,sum(earnings) earnings,sum(loss) loss from teaching_lines where receipt=t.receipt) l on true
 where o.verified is not null and to_char(o.verified at time zone 'Africa/Cairo','YYYY-MM')<=${period}
 and (l.cash is null or l.cash<>o.due-h.refunded or l.fees<>f.fees) order by t.receipt`;
  requireValue(
    rows.every((r) => r.prior || r.origin === period),
    "Close previous sales first",
  );
  const [mismatch] =
    await tx`select 1 from teaching_report r where period<=${period} and (
    r.refunded<>(select coalesce(sum(amount),0) from campus_refunds where order_id=r.receipt) or
    r.ambassador<>coalesce((select sum(pending+available) from campus_ledger where order_id=r.receipt),0)) limit 1`;
  requireValue(
    !mismatch,
    "Reconcile refunds and ambassador ledger before closing",
  );
  const [gap] = await tx`with events as (
 select order_id receipt,created_at stamp from campus_refunds
 union all select receipt,created from teaching_fees f where exists(select from teaching_fees x where x.receipt=f.receipt and x.id<f.id)
 ) select 1 from events join teaching_sales using(receipt)
 where to_char(stamp at time zone 'Africa/Cairo','YYYY-MM')<${period}
 and to_char(stamp at time zone 'Africa/Cairo','YYYY-MM')>coalesce((select max(period) from teaching_closings),'') limit 1`;
  requireValue(!gap, "Close earlier adjustments first");
  const [earlier] =
    await tx`select 1 from teaching_open_costs e where period<${period} and not void and not exists(select from teaching_closings c where c.period=e.period) limit 1`;
  requireValue(!earlier, "Unclosed prior expenses");
  const { rows: fresh, overhead } = distribute(
    rows.filter((s) => !s.prior),
    costs.filter((c) => c.approver),
  );
  const lines = fresh.map(({ s, expenses, allocations }) => ({
    receipt: s.receipt,
    teacher: s.teacher,
    allocations,
    ...split(s, expenses),
  }));
  for (const s of rows) {
    if (!s.prior) continue;
    const next = split(s, s.prior.expenses);
    for (const key of Object.keys(next) as (keyof Prior)[])
      next[key] -= s.prior[key];
    lines.push({
      receipt: s.receipt,
      teacher: s.teacher,
      allocations: [],
      ...next,
    });
  }
  const missing = rows.filter((r) => r.fees === null).map((r) => r.receipt);
  const drafts = costs.filter((c) => !c.approver).length;
  const digest = createHash("sha256")
    .update(JSON.stringify({ period, rows, costs, lines, overhead }))
    .digest("hex");
  return {
    period,
    lines,
    overhead,
    digest,
    missing,
    drafts,
    ready: !drafts && !missing.length && period < current,
  };
}
export async function accounting(tx: Tx, admin: number, b: Body) {
  const action = b.action;
  if (action === "preview" || action === "close") {
    const period = month(b.period);
    if (action === "close") {
      const [same] =
        await tx`select 1 from teaching_closings where period=${period} and digest=${field(b.digest, 64)}`;
      if (same) return { period };
    }
    const result = await timed(
      action === "close" ? "teaching.close" : "teaching.preview",
      () => calculate(tx, period),
    );
    if (action === "preview") return result;
    requireValue(
      result.ready && result.digest === b.digest && b.reconciled === "yes",
      "Reconcile receipts, fees and expenses and review the latest preview",
    );
    await tx`insert into teaching_closings(period,digest,creator,overhead) values(${period},${result.digest},${admin},${result.overhead})`;
    // Keep one locked transaction and the original order, but bound round trips
    // and parameters independently of the number of receipts in the month.
    const batchSize = 200;
    for (let i = 0; i < result.lines.length; i += batchSize) {
      const records = result.lines.slice(i, i + batchSize).map((line) => ({
        ...line,
        period,
        allocations: tx.json(line.allocations),
      }));
      await tx`insert into teaching_lines ${tx(records)}`;
    }
    return { period };
  }
  await tx`select pg_advisory_xact_lock(664422)`;
  if (action === "fee") {
    const id = integer(b.id);
    const [sale] =
      await tx`select o.due,(select sum(amount)::int from teaching_fees where receipt=o.id) total from campus_orders o join teaching_sales t on t.receipt=o.id where o.id=${id} and verified is not null`;
    const amount = money(b.amount) * (b.direction === "reverse" ? -1 : 1);
    requireValue(
      sale &&
        (sale.total === null || amount !== 0) &&
        (sale.total ?? 0) + amount >= 0 &&
        (sale.total ?? 0) + amount <= sale.due,
      "Check fee and receipt",
    );
    await tx`insert into teaching_fees(receipt,amount,reference,creator) values(${id},${amount},${ref(b.reference)},${admin})`;
  } else if (action === "expense") {
    const period = month(b.period),
      scope = field(b.scope),
      amount = integer(money(b.amount));
    await locked(tx, period);
    const category = field(b.category, 80);
    requireValue(
      [
        "hosting",
        "video",
        "support",
        "tools",
        "marketing",
        "maintenance",
        "admin",
        "domain",
      ].includes(category),
      "Invalid expense type",
    );
    const [row] =
      await tx`insert into teaching_expenses(period,category,description,amount,reference,paid,creator,scope,teacher,course)
 values(${period},${category},${field(b.description, 500)},${amount},${ref(b.reference)},${field(b.paid, 10)},${admin},${scope},${scope === "teacher" ? integer(b.target) : null},${scope === "course" ? integer(b.target) : null}) returning id`;
    return { id: row.id };
  } else if (action === "reverseCost") {
    const [cost] =
      await tx`select period from teaching_open_costs where id=${integer(b.id)} and approver is not null for update`;
    requireValue(cost, "Expense unavailable");
    await locked(tx, cost.period);
    await tx`insert into teaching_cost_reversals(expense,actor,reason) values(${integer(b.id)},${admin},${field(b.reason, 500)})`;
  } else if (action === "approveCost" || action === "voidCost") {
    const [c] =
      await tx`select * from teaching_expenses where id=${integer(b.id)} and not void and approver is null for update`;
    requireValue(c, "Expense unavailable");
    await locked(tx, c.period);
    if (action === "approveCost" && (c.teacher || c.course)) {
      const [agreement] = await tx`select shared,budget,
        (select coalesce(sum(e.amount),0) from teaching_open_costs e left join teaching_courses m on e.course=m.course
         where e.period=${c.period} and e.approver is not null and coalesce(e.teacher,m.teacher)=t.teacher) used
        from teaching_terms t where teacher=coalesce(${c.teacher}::int,(select teacher from teaching_courses where course=${c.course}))
        order by starts desc limit 1`;
      requireValue(
        agreement?.shared &&
          Number(agreement.used) + c.amount <= agreement.budget,
        "Direct charges exceed agreed monthly budget",
      );
    }
    await tx`update teaching_expenses set approver=${admin},void=${action === "voidCost"} where id=${integer(b.id)}`;
    if (action === "approveCost") await calculate(tx, c.period);
  } else if (action === "reserve") {
    const teacher = integer(b.teacher),
      amount = integer(money(b.amount)),
      period = month(b.period);
    const key = field(b.requestKey, 36);
    requireValue(
      /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(key),
      "Missing payout key",
    );
    const [prior] =
      await tx`select * from teaching_payouts where request_key=${key}`;
    if (prior) {
      requireValue(
        prior.creator === admin &&
          prior.teacher === teacher &&
          prior.period === period &&
          Number(prior.amount) === amount,
        "Payout key conflict",
      );
      return { id: prior.id };
    }
    const [p] =
      await tx`select destination from teaching_profiles where id=${teacher} for update`;
    requireValue(p?.destination, "Missing payout destination");
    const [pending] =
      await tx`select 1 from teaching_report r where teacher=${teacher} and settled_cash is not null and
    (settled_cash<>net or fees<>(select sum(fees) from teaching_lines l where l.receipt=r.receipt)) limit 1`;
    requireValue(
      !pending,
      "Close pending adjustments before reserving a payout",
    );
    const [wallet] = await tx`with entries as (
 select period,earnings value from teaching_lines where teacher=${teacher}
 union all select period,-amount from teaching_payouts where teacher=${teacher} and status in ('paid','reserved'))
 select sum(value)>=${amount} and sum(value) filter(where period=${period})>=${amount} enough from entries`;
    requireValue(wallet.enough, "Insufficient payable");
    const [row] =
      await tx`insert into teaching_payouts(request_key,teacher,period,amount,destination,creator) values(${key},${teacher},${period},${amount},${"••••" + p.destination},${admin}) returning id`;
    return { id: row.id };
  } else {
    requireValue(action === "transfer", "Unknown action");
    const status = field(b.status);
    requireValue(
      ["paid", "failed", "cancelled", "reversed"].includes(status),
      "Invalid status",
    );
    if (status === "paid") {
      const [pending] =
        await tx`select 1 from teaching_report r where teacher=(select teacher from teaching_payouts where id=${integer(b.id)}) and settled_cash is not null and
      (settled_cash<>net or fees<>(select sum(fees) from teaching_lines l where l.receipt=r.receipt)) limit 1`;
      requireValue(!pending, "Pending adjustments require reconciliation");
      const [balance] =
        await tx`select sum(balance)>=0 valid from teaching_wallet where teacher=(select teacher from teaching_payouts where id=${integer(b.id)})`;
      requireValue(balance?.valid, "Insufficient balance after adjustments");
    }
    const [row] =
      await tx`update teaching_payouts set status=${status},updated=now(),reference=coalesce(reference,${status === "paid" ? ref(b.reference) : null}) where id=${integer(b.id)} and status=${status === "reversed" ? "paid" : "reserved"} returning id`;
    requireValue(row, "Invalid transfer transition");
  }
  return {};
}
