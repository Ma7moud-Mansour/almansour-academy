import { createHmac, timingSafeEqual } from "node:crypto";
export function secretFor(email: string) {
  const keys = JSON.parse(process.env.ADMIN_TOTP_KEYS || "{}");
  const key = keys[email];
  if (typeof key !== "string" || !/^[A-Z2-7]{32}$/.test(key)) return null;
  const bits = Array.from(key, (c) =>
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0"),
  ).join("");
  return Buffer.from(bits.match(/.{8}/g)!.map((n) => parseInt(n, 2)));
}
export function verifyOtp(key: Buffer, code: string, now = Date.now()) {
  if (!/^\d{6}$/.test(code)) return null;
  for (const drift of [0, -1, 1]) {
    const step = Math.floor(now / 30000) + drift;
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(step));
    const hash = createHmac("sha1", key).update(counter).digest();
    const value = (hash.readUInt32BE(hash[19] & 15) & 0x7fffffff) % 1000000;
    if (
      timingSafeEqual(
        Buffer.from(code),
        Buffer.from(String(value).padStart(6, "0")),
      )
    )
      return step;
  }
  return null;
}
export const proof = (key: Buffer, token: string) =>
  createHmac("sha256", key)
    .update("admin-session:" + token)
    .digest("hex");
