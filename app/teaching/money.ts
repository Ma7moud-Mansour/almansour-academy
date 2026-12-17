import { groupBy } from "../group-by.ts";
import { integer, proportion, requireValue } from "../campus/rules.ts";
export type Funding = "shared" | "teacher" | "platform";
export function allocate(amount: number, weights: number[]) {
  integer(amount, 0);
  const total = weights.reduce(
    (sum, w) => sum + BigInt(integer(w, 0, Number.MAX_SAFE_INTEGER)),
    BigInt(0),
  );
  if (!total) return weights.map(() => 0);
  const products = weights.map((w) => BigInt(amount) * BigInt(w));
  const parts = products.map((p) => Number(p / total));
  const order = products
    .map((p, i) => ({ i, r: p % total }))
    .sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
  const left = amount - parts.reduce((a, b) => a + b, 0);
  for (let i = 0; i < left; i++) parts[order[i].i]++;
  return parts;
}
export type Sale = {
  receipt: number;
  course: number;
  teacher: number;
  rate: number;
  shared: boolean;
  budget: number;
  due: number;
  refunded: number;
  discount: number;
  commission: number;
  fees: number | null;
  funding: Funding;
  referral: Funding;
};
export function split(s: Sale, expenses = 0) {
  const cash = integer(s.due - s.refunded, 0, s.due);
  integer(s.rate, 0, 10000);
  const remaining = (n: number) =>
    s.due ? n - proportion(n, s.refunded, s.due) : 0;
  const ambassador = remaining(s.commission),
    fees = s.fees ?? 0;
  const net = cash - fees - ambassador - expenses,
    base = Math.max(0, net);
  const commission = proportion(base, s.rate, 10000);
  const shift = (mode: Funding, n: number) =>
    mode === "platform"
      ? proportion(n, 10000 - s.rate, 10000)
      : mode === "teacher"
        ? -proportion(n, s.rate, 10000)
        : 0;
  const subsidy = shift(s.funding, remaining(s.discount)),
    referral_shift = shift(s.referral, ambassador);
  const earnings = base - commission + subsidy + referral_shift;
  requireValue(
    earnings >= 0,
    "Funding exceeds entitlement. Resolve before closing.",
  );
  const loss = Math.max(0, -net);
  requireValue(
    Number.isSafeInteger(earnings) &&
      cash ===
        fees +
          ambassador +
          expenses +
          commission -
          subsidy -
          referral_shift +
          earnings -
          loss,
    "Unbalanced sale",
  );
  return {
    cash,
    fees,
    ambassador,
    expenses,
    commission,
    subsidy,
    referral_shift,
    earnings,
    loss,
  };
}
export type Cost = {
  id: number;
  amount: number;
  category: string;
  scope: "platform" | "global" | "teacher" | "course";
  teacher: number | null;
  course: number | null;
};
export function distribute(sales: Sale[], costs: Cost[]) {
  const rows = sales.map((s) => ({
    s,
    weight: s.due - s.refunded,
    expenses: 0,
    allocations: [] as {
      id: number;
      category: string;
      weight: number;
      amount: number;
    }[],
  }));
  let overhead = 0;
  const used = new Map<number, number>();
  for (const c of costs) {
    const eligible = rows.filter(
      ({ s, weight }) =>
        weight > 0 &&
        s.shared &&
        c.scope !== "platform" &&
        (!c.teacher || s.teacher === c.teacher) &&
        (!c.course || s.course === c.course),
    );
    if (!eligible.length) {
      overhead += c.amount;
      continue;
    }
    const groups = Array.from(
      groupBy(eligible, (row) => row.s.teacher),
    ).sort(([a], [b]) => a - b);
    const shares = allocate(
      c.amount,
      groups.map(([, items]) =>
        items.reduce((sum, item) => sum + item.weight, 0),
      ),
    );
    groups.forEach(([teacher, items], i) => {
      if (c.scope !== "global") {
        const charge = (used.get(teacher) ?? 0) + shares[i];
        requireValue(
          items.every(({ s }) => charge <= s.budget),
          "Direct charges exceed agreed monthly budget",
        );
        used.set(teacher, charge);
      }
      const parts = allocate(
        shares[i],
        items.map((item) => item.weight),
      );
      items.forEach((row, j) => {
        row.expenses += parts[j];
        if (parts[j])
          row.allocations.push({
            id: c.id,
            category: c.category,
            weight: row.weight,
            amount: parts[j],
          });
      });
    });
  }
  return { rows, overhead };
}
