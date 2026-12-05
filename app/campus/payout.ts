import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { lockProfile, notice, releaseDue, wallet, type Tx } from "./finance.ts";
import { requireValue } from "./rules.ts";

function payoutKey() {
  const key = Buffer.from(process.env.CAMPUS_PAYOUT_KEY ?? "", "base64");
  requireValue(
    key.length === 32,
    "The administrator must configure the payout encryption key.",
  );
  return key;
}
function seal(value: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", payoutKey(), iv);
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data]
    .map((v) => v.toString("base64"))
    .join(".");
}
export function openDestination(value: string) {
  const [iv, tag, data] = value.split(".").map((v) => Buffer.from(v, "base64"));
  const cipher = createDecipheriv("aes-256-gcm", payoutKey(), iv);
  cipher.setAuthTag(tag);
  return Buffer.concat([cipher.update(data), cipher.final()]).toString("utf8");
}
export async function requestWithdrawal(
  tx: Tx,
  student: number,
  amount: number,
  method: string,
  destination: string,
  key: string,
) {
  await lockProfile(tx, student, true);
  const [previous] =
    await tx`select id,amount,method,destination from campus_withdrawals where ambassador_id=${student} and request_key=${key}`;
  if (previous) {
    requireValue(
      previous.amount === amount &&
        previous.method === method &&
        openDestination(previous.destination) === destination,
      "This request identifier has already been used.",
    );
    return previous.id;
  }
  const [policy] = await tx`select minimum,bank from campus_settings`;
  const valid =
    method === "instapay"
      ? /^[\w.+-]{2,60}@instapay$/i.test(destination)
      : method === "vodafone"
        ? /^01[0125]\d{8}$/.test(destination)
        : method === "bank" && policy.bank && /^EG\d{27}$/i.test(destination);
  requireValue(valid, "Check the payout method and destination.");
  await releaseDue(tx, student);
  const balance = await wallet(tx, student);
  requireValue(
    amount >= policy.minimum && amount <= balance.available,
    "Amount exceeds available funds or is below the minimum.",
  );
  const account = destination.split("@")[0];
  const mask =
    "••••" + account.slice(-Math.min(4, Math.floor(account.length / 2)));
  const [w] =
    await tx`insert into campus_withdrawals(ambassador_id,amount,method,destination,mask,request_key) values(${student},${amount},${method},${seal(destination)},${mask},${key}) returning id`;
  await tx`insert into campus_ledger(ambassador_id,event_key,kind,withdrawal_id,available,reserved) values(${student},${"reserve:" + w.id},'reserve',${w.id},${-amount},${amount})`;
  await notice(tx, student, "Withdrawal submitted · #" + w.id);
  return w.id;
}
const transitions: Record<string, string[]> = {
  pending: ["approved", "rejected", "cancelled"],
  approved: ["processing", "rejected"],
  processing: ["paid", "rejected"],
};
export async function changeWithdrawal(
  tx: Tx,
  id: number,
  status: string,
  actorStudent: number | null,
  ref: string,
  proof: string,
) {
  const [identity] =
    await tx`select ambassador_id from campus_withdrawals where id=${id}`;
  requireValue(
    identity &&
      (actorStudent === null ||
        (identity.ambassador_id === actorStudent && status === "cancelled")),
    "Withdrawal unavailable.",
  );
  const p = await lockProfile(tx, identity.ambassador_id);
  const [w] =
    await tx`select * from campus_withdrawals where id=${id} for update`;
  if (w.status === status) {
    requireValue(
      status !== "paid" || w.reference === ref,
      "Payout reference differs.",
    );
    return;
  }
  requireValue(
    transitions[w.status]?.includes(status),
    "Invalid withdrawal transition.",
  );
  const paid = status === "paid",
    release = ["rejected", "cancelled"].includes(status);
  if (!release) {
    requireValue(
      p.status === "active" &&
        p.student_active &&
        (await wallet(tx, p.student_id)).available >= 0,
      "Resolve the account status or balance before paying.",
    );
    if (paid)
      requireValue(
        ref.length > 0 && proof.length > 0,
        "Enter the external payout reference and proof.",
      );
  }
  await tx`update campus_withdrawals set status=${status},reference=${paid ? ref : null},proof=${paid ? proof : null} where id=${id}`;
  if (paid || release)
    await tx`insert into campus_ledger(ambassador_id,event_key,kind,withdrawal_id,reserved,available,withdrawn)
    values(${p.student_id},${"settle:" + id},${paid ? "paid" : "unreserve"},${id},${-w.amount},${release ? w.amount : 0},${paid ? w.amount : 0})`;
  await notice(tx, p.student_id, `Withdrawal #${id} · ${status}`);
}
