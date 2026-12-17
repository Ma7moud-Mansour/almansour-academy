import { timed } from "../performance.ts";
import type { Tx } from "../campus/finance.ts";
import { integer, field, requireValue } from "../campus/rules.ts";
import { profile, curriculum, type Actor } from "./service.ts";
import { month } from "./finance.ts";
import { split, type Sale } from "./money.ts";
import {
  reportOptions,
  reportPage,
  pageSize as size,
} from "./report-options.ts";
export async function report(tx: Tx, a: Actor, raw: Record<string, unknown>) {
  const tab = String(raw.tab || "overview");
  const data = await timed("teaching.report", () =>
    query(tx, a, {
      ...reportOptions(tab, !!a.admin, raw),
      tab,
    }),
  );
  return { ...data, ...reportPage(data.rows) };
}
async function query(tx: Tx, a: Actor, q: Record<string, unknown>) {
  const admin = !!a.admin;
  const me = admin ? null : await profile(tx, a);
  const teacher: number | null = me
    ? me.id
    : q.teacher
      ? integer(q.teacher)
      : null;
  const period = q.period ? month(q.period) : null,
    course = q.course ? integer(q.course) : null;
  const page = q.page ? integer(q.page, 1, 100000) : 1,
    offset = (page - 1) * size;
  const search = "%" + field(q.search, 80, false) + "%",
    status = field(q.status, 20, false);
  const tab = q.tab || "overview";
  const scope = tx`(${teacher}::int is null or teacher=${teacher}) and (${course}::int is null or course=${course})`;
  const dates = tx`(${period}::text is null or period=${period})`;
  const owner = tx`(${teacher}::int is null or teacher=${teacher})`;
  const limit = tx`limit ${size + 1} offset ${offset}`;
  if (tab === "cash")
    return {
      rows: await tx`with movement as (
 select period,due,0 refunded from teaching_report where ${scope}
 union all select to_char(f.created_at at time zone 'Africa/Cairo','YYYY-MM'),0,f.amount
 from teaching_report r join campus_refunds f on f.order_id=r.receipt where ${scope}
 ) select period,sum(due) due,sum(refunded) refunded,sum(due-refunded) net from movement where ${dates} group by period order by period desc ${limit}`,
    };
  if (tab === "overview") {
    // Broad reports touch every receipt. Roll its fee adjustments up once.
    // Scoped reports keep the existing indexed lookups for a small result set.
    const broad = !teacher && !course && !period;
    const fee = broad ? tx`f.total` : tx`r.fees`;
    const feeJoin = broad
      ? tx`left join (select receipt,sum(amount)::int total from teaching_fees group by receipt) f using(receipt)`
      : tx``;
    const [sales] =
      await tx`select count(*) orders,count(distinct student_id) students,sum(gross) gross,sum(discount) discount,sum(due) due,sum(refunded) refunded,sum(net) net,sum(${fee}) fees,count(*) filter(where ${fee} is null) missing,sum(ambassador) ambassador,count(promo_code) uses
 from teaching_report r ${feeJoin} where ${scope} and ${dates}`;
    const [courses] =
      await tx`select count(*) filter(where selling) published,(select count(*) from teaching_requests join teaching_courses using(course) where ${scope} and status='pending') pending from teaching_courses where ${scope}`;
    const [wallet] =
      await tx`select sum(finalized) finalized,sum(balance) balance,sum(paid) paid,sum(reserved) reserved from teaching_wallet where ${owner} and ${dates}`;
    const [book] =
      await tx`select sum(commission) commission,sum(expenses) expenses,sum(loss) loss,sum(earnings) earnings,sum(commission-subsidy-referral_shift-loss) profit from teaching_lines join (select receipt,course from teaching_sales)s using(receipt) where ${scope} and ${dates}`;
    const [platform] =
      admin && !teacher && !course
        ? await tx`select (select count(*) from teaching_profiles where status='active') active,(select sum(amount) from teaching_open_costs where approver is not null and not void and ${dates}) costs,sum(overhead) overhead from teaching_closings where ${dates}`
        : [];
    // Line earnings are NOT NULL. Only receipts without any line need an estimate.
    let estimate: number | null = 0;
    for await (const batch of tx<
      Sale[]
    >`select receipt,course,teacher,rate,shared,due,refunded,promo_discount discount,original_commission commission,fees,funding,referral from teaching_report r where ${scope} and ${dates}
      and not exists(select 1 from teaching_lines l where l.receipt=r.receipt)`.cursor(
      200,
    )) {
      try {
        for (const sale of batch) estimate += split(sale).earnings;
      } catch {
        estimate = null;
        break;
      }
    }
    const summary = {
      estimate,
      ...sales,
      ...courses,
      ...wallet,
      ...book,
      ...platform,
      profit: Number(book.profit) - Number(platform?.overhead ?? 0),
    };
    const trend =
      await tx`with sales as (select period,sum(due) due,sum(refunded) refunded,sum(net) net,count(*) orders from teaching_report where ${scope} and ${dates} group by period),
      settlements as (select period,sum(earnings) earnings,sum(commission-subsidy-referral_shift-loss) profit from teaching_lines join (select receipt,course from teaching_sales)s using(receipt) where ${scope} and ${dates} group by period),
      costs as (select period,overhead from teaching_closings where ${!!platform} and ${dates})
      select period,due,refunded,net,orders,earnings,case when profit is not null or overhead is not null then coalesce(profit,0)-coalesce(overhead,0) end profit from sales full join settlements using(period) full join costs using(period) order by period desc ${limit}`;
    return { rows: trend, summary };
  }
  if (tab === "courses")
    return {
      me: me ? { id: me.id } : null,
      rows: await tx`select m.course,m.teacher,c.title,m.version,m.selling,c.price_piasters price,c.description,c.requirements,c.tag,c.thumbnail_url thumbnail,s.*
 from teaching_courses m join courses c on c.id=m.course left join lateral
 (select count(*) orders,count(distinct student_id) students,sum(gross) gross,sum(discount) discount,sum(net) net,sum(refunded) refunded,count(promo_code) uses,sum(ambassador) ambassador,sum(earnings) earnings from teaching_report r where r.course=m.course and ${dates})s on true
 where ${scope} and c.title ilike ${search} order by m.course desc ${limit}`,
      lessons:
        course &&
        (await tx`select 1 from teaching_courses where ${scope}`).length
          ? await curriculum(tx, course)
          : [],
    };
  if (tab === "requests")
    return {
      me: me ? { id: me.id } : null,
      rows: await tx`select r.id,r.course,(select title from courses where id=r.course) title,(select name from teaching_profiles where id=teacher) instructor_name,teacher,r.kind,r.status,r.version,teaching_courses.version current_version,(select price_piasters from courses where id=r.course) current_price,r.reason,r.feedback,r.created,r.reviewed,r.previous,r.proposal from teaching_requests r join teaching_courses using(course) where ${scope} and (${status}='' or r.status=${status}) and (${field(q.kind, 20, false)}='' or r.kind=${field(q.kind, 20, false)}) and r.status<>'cancelled' and (not ${admin} or r.status<>'draft') order by r.created desc ${limit}`,
    };
  if (tab === "students")
    return {
      rows: await tx`select course,(select title from courses where id=course) title,teacher,e.id enrollment,e.status,round(e.progress_percent::numeric,1) progress,e.enrolled_at from enrollments e join teaching_courses on course=e.course_id where ${scope} and (${status}='' or e.status::text=${status}) order by e.id desc ${limit}`,
    };
  if (tab === "sales") {
    const rows =
      await tx`select receipt,course,title,teacher,period,verified,status,gross,discount,due,refunded,net,promo_code,promo_discount,original_commission,funding,referral,referral_rate,ambassador_id,ambassador,rate,fees,expenses,earnings,profit,terms,version,settled_cash from teaching_report where ${scope} and ${dates} and (${status}='' or status=${status}) and concat_ws(' ',receipt,title,promo_code) ilike ${search} order by ${q.sort === "net" ? tx`net desc nulls last,` : q.sort === "date" ? tx`verified desc,` : tx``} receipt desc ${limit}`;
    return {
      rows: rows.map((r) => {
        let estimate = null;
        if (r.earnings === null)
          try {
            estimate = split({
              ...r,
              discount: r.promo_discount,
              due: r.due,
              refunded: r.refunded,
              commission: r.original_commission,
              fees: r.fees,
              rate: r.rate,
              funding: r.funding,
              referral: r.referral,
              receipt: r.receipt,
              course: r.course,
              teacher: r.teacher,
              shared: true,
              budget: 0,
            }).earnings;
          } catch {
            estimate = null;
          }
        return { ...r, estimate };
      }),
    };
  }
  if (tab === "promos")
    return {
      rows: await tx`with page as materialized (
 select p.code,p.course,m.teacher,p.enabled,case when not p.fixed then p.discount end rate_discount,case when p.fixed then p.discount end fixed_discount,p.minimum,p.personal,p.funding,p.cap,p.starts,p.ends from teaching_promos p join teaching_courses m using(course)
 where ${scope} and p.code ilike ${search} order by starts desc, p.code ${limit}
 ), totals as (
 select promo_code,count(*) uses,sum(net) net,sum(discount) discount,sum(earnings) earnings
 from teaching_report r join (select code from page) p on p.code=r.promo_code where ${dates} group by promo_code
 )
 select page.*,coalesce(t.uses,0) uses,t.net,t.discount,t.earnings
 from page left join totals t on t.promo_code=page.code order by page.starts desc,page.code`,
    };
  if (tab === "attribution")
    return {
      rows: await tx`select course,teacher,promo_code,ambassador_id,count(*) uses,count(*) filter(where net>0) retained,sum(gross) gross,sum(discount) discount,sum(refunded) refunded,sum(net) net,sum(ambassador) ambassador,sum(earnings) earnings
    from teaching_report where ${scope} and ${dates} and promo_code ilike ${search} group by course,teacher,promo_code,ambassador_id order by course,promo_code,ambassador_id,teacher ${limit}`,
    };
  if (tab === "terms")
    return {
      rows: await tx`select id,teacher,starts,rate,shared,budget,notice,referral from teaching_terms where ${owner} order by starts desc ${limit}`,
      me,
    };
  if (tab === "wallet")
    return {
      rows: await tx`select w.*,${admin ? tx`p.name,p.destination` : tx`p.name`} from teaching_wallet w join teaching_profiles p on p.id=w.teacher where ${owner} and ${dates} order by period desc,teacher ${limit}`,
    };
  if (tab === "payouts")
    return {
      rows: await tx`select id,teacher,(select name from teaching_profiles where id=teacher) name,period,amount,destination,status,reference,created,updated from teaching_payouts where ${owner} and ${dates} and (${status}='' or status=${status}) order by id desc ${limit}`,
    };
  if (tab === "lines")
    return {
      rows: await tx`select l.*,s.course,s.terms from teaching_lines l join teaching_sales s using(receipt) where ${scope} and ${dates} ${q.receipt ? tx`and l.receipt=${integer(q.receipt)}` : tx``} order by period desc,receipt ${limit}`,
    };
  requireValue(admin, "Unauthorized");
  if (tab === "people")
    return {
      rows: await tx`select p.id,p.name,json_build_object('status',coalesce(b.status,'none'),'live',d.teacher is not null,'featured',spt.featured,'priority',coalesce(spt.priority,100),'completion',coalesce(b.completion,0),'updated',spt.updated) publication,p.email,p.status,p.accepted,p.agreement,p.can_edit,p.destination,r.rate,r.shared,r.budget,r.referral,
(select count(*) from teaching_requests a join teaching_courses c using(course) where c.teacher=p.id and a.status='pending') pending,
 (select count(*) from teaching_courses where teacher=p.id) courses,
 (select sum(balance) from teaching_wallet where teacher=p.id) balance,
 (select max(updated) from teaching_payouts where teacher=p.id and status='paid') latest,s.*
 from teaching_profiles p join lateral(select rate,shared,budget,referral from teaching_terms where teacher=p.id order by starts desc limit 1)r on true
 left join teaching_public spt on spt.teacher=p.id
 left join teaching_directory d on d.teacher=p.id
 left join lateral(select status,completion from teaching_bios where teacher=p.id order by id desc limit 1)b on true
 left join lateral(select sum(net) net,count(distinct student_id) students from teaching_report where teacher=p.id and ${dates})s on true
 where (${teacher}::int is null or p.id=${teacher}) and (case ${field(q.publication, 20, false)}::text
 when '' then true when 'live' then d.teacher is not null when 'private' then d.teacher is null when 'featured' then spt.featured
 else coalesce(b.status,'none')=${field(q.publication, 20, false)} end)
 and concat_ws(' ',p.email,p.name) ilike ${search} and (${status}='' or p.status=${status}) order by ${q.sort === "net" ? tx`s.net desc nulls last,` : q.sort === "status" ? tx`p.status,` : tx``} p.id desc ${limit}`,
    };
  if (tab === "legacy")
    return {
      rows: await tx`select c.id,c.title,c.status,c.price_piasters price,c.instructor_id from courses c where not exists(select from teaching_courses where course=c.id) and title ilike ${search} order by id ${limit}`,
    };
  if (tab === "expenses")
    return {
      rows: await tx`select e.*,r.actor,r.reason,r.created reversed_at from teaching_expenses e left join teaching_cost_reversals r on r.expense=e.id where ${dates} and (${status}='' or (${status}='draft' and e.approver is null and not e.void)) order by e.id desc ${limit}`,
    };
  if (tab === "closing")
    return {
      rows: await tx`select period,creator,created,overhead from teaching_closings order by period desc ${limit}`,
    };
  if (tab === "reconcile")
    return {
      rows: await tx`select * from (select r.receipt,r.course,r.teacher,r.period,o.reference,r.due,r.refunded,r.fees,r.net,r.settled_cash,r.ambassador,
     case when r.fees is null then 'missing_fee'
       when r.refunded<>(select coalesce(sum(amount),0) from campus_refunds where order_id=r.receipt) then 'refund_mismatch'
       when r.ambassador<>coalesce((select sum(pending+available) from campus_ledger where order_id=r.receipt),0) then 'referral_mismatch'
       when r.settled_cash is null then 'open'
       when r.net<>r.settled_cash or r.fees<>(select sum(fees) from teaching_lines where receipt=r.receipt) then 'adjustment'
       else 'balanced' end reconciliation
     from teaching_report r join campus_orders o on o.id=r.receipt where ${scope} and ${dates} and concat_ws(' ',o.reference,r.receipt) ilike ${search} ) checks where (${status}='' or reconciliation=${status}) order by receipt desc ${limit}`,
    };
  if (tab === "fees")
    return {
      rows: await tx`select f.id,f.receipt,f.amount,f.reference,f.created,o.reference payment from teaching_fees f join campus_orders o on o.id=f.receipt order by f.id desc ${limit}`,
    };
  requireValue(tab === "audit", "Invalid report");
  return {
    rows: await tx`select * from teaching_audit where action ilike ${search} order by id desc ${limit}`,
  };
}
