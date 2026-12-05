export type Tiers = [number, number][];
export const defaultTiers: Tiers = [
  [1, 1000],
  [10, 1500],
  [25, 2000],
  [50, 2500],
];
export const levels = ["Bronze", "Silver", "Gold", "Diamond"];
export class ProgramError extends Error {}
export function requireValue(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) throw new ProgramError(message);
}
export function integer(value: unknown, min = 1, max = 2147483647) {
  requireValue(
    typeof value === "number" ||
      (typeof value === "string" && /^\d+$/.test(value)),
    "Enter a whole number.",
  );
  const n = Number(value);
  requireValue(
    Number.isSafeInteger(n) && n >= min && n <= max,
    "Number outside the allowed range.",
  );
  return n;
}
export function money(value: unknown) {
  const s = String(value ?? "").trim();
  requireValue(/^\d{1,8}(\.\d{1,2})?$/.test(s), "Enter a valid EGP amount.");
  const [whole, part = ""] = s.split(".");
  return integer(Number(whole) * 100 + Number(part.padEnd(2, "0")), 0);
}
export function proportion(
  amount: number,
  numerator: number,
  denominator: number,
) {
  return Number(
    (BigInt(amount) * BigInt(numerator) * BigInt(2) + BigInt(denominator)) /
      (BigInt(denominator) * BigInt(2)),
  );
}
export function tierIndex(sale: number, tiers: Tiers) {
  return Math.max(
    0,
    tiers.findLastIndex(([first]) => sale >= first),
  );
}
export function estimate(
  base: number,
  sales: number,
  discount: number,
  tiers: Tiers,
) {
  const net = base - proportion(base, discount, 10000);
  return tiers.reduce(
    (sum, [first, rate], i) =>
      sum +
      Math.max(0, Math.min(sales + 1, tiers[i + 1]?.[0] ?? sales + 1) - first) *
        proportion(net, rate, 10000),
    0,
  );
}
export function ruleSet(value: unknown): Tiers {
  requireValue(
    Array.isArray(value) && value.length === 4,
    "Enter four tier boundaries and rates.",
  );
  const tiers: Tiers = value.map((row) => {
    requireValue(Array.isArray(row) && row.length === 2, "Invalid tier.");
    return [integer(row[0]), integer(row[1], 0, 10000)];
  });
  requireValue(
    tiers[0][0] === 1 &&
      tiers.every(
        ([first, rate], i) =>
          !i || (first > tiers[i - 1][0] && rate >= tiers[i - 1][1]),
      ),
    "Tiers must increase from sale one.",
  );
  return tiers;
}
export function field(value: unknown, max = 200, required = true) {
  const s = typeof value === "string" ? value.trim() : "";
  requireValue(
    s.length <= max && (!required || s.length > 0),
    "Missing or invalid text field.",
  );
  return s;
}
export function uuid(value: unknown) {
  requireValue(
    typeof value === "string" &&
      /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value),
    "Invalid request identifier.",
  );
  return value;
}
