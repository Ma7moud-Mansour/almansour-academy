// One contract for the UI, links, API and page exports.
const scope = "teacher course period";
const supported: Record<string, string> = {
  overview: scope,
  cash: scope,
  lines: scope + " receipt",
  people: "teacher period publication status search sort",
  courses: scope + " search",
  students: "teacher course status",
  requests: "teacher course status kind",
  sales: scope + " status search sort",
  promos: scope + " search",
  attribution: scope + " search",
  reconcile: scope + " search status",
  wallet: "teacher period",
  payouts: "teacher period status",
  terms: "teacher",
  legacy: "search",
  expenses: "period status",
  audit: "search",
  fees: "",
  closing: "",
};
export function allowed(tab: string, admin: boolean) {
  return (supported[tab] ?? "")
    .split(" ")
    .filter((k) => k && (admin || k !== "teacher"));
}
export function reportOptions(
  tab: string,
  admin: boolean,
  q: Record<string, unknown>,
) {
  const keys = allowed(tab, admin);
  const selected: Record<string, string> = {};
  for (const key of [...keys, "lang", "page"]) {
    const v = q[key];
    if (typeof v === "string" && v.trim()) selected[key] = v.trim();
    else if (typeof v === "number" && Number.isSafeInteger(v))
      selected[key] = String(v);
  }
  return selected;
}
export const pageSize = 25;
export function reportPage<T>(rows: T[]) {
  return { rows: rows.slice(0, pageSize), hasNext: rows.length > pageSize };
}
