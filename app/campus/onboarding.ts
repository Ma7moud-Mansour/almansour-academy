import { randomBytes, createHash } from "node:crypto";
import { notice, type Tx } from "./finance.ts";
import { field, requireValue } from "./rules.ts";
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export async function activate(tx: Tx, student: number, university: string) {
  await tx`insert into campus_profiles(student_id,university,code) values(${student},${university},${"EM" + randomBytes(6).toString("hex").toUpperCase()})`;
  await tx`insert into campus_ledger(ambassador_id,event_key,kind) values(${student},${"opening:" + student},'opening')`;
  await notice(
    tx,
    student,
    "Application approved · Your personal code is ready.",
  );
}
export async function reviewApplication(
  tx: Tx,
  student: number,
  status: string,
) {
  const [a] =
    await tx`select * from campus_applications where student_id=${student} for update`;
  requireValue(
    a &&
      !["approved", "rejected"].includes(a.status) &&
      ["approved", "review", "rejected", "waitlisted"].includes(status),
    "Invalid application transition.",
  );
  await tx`update campus_applications set status=${status} where student_id=${student}`;
  if (status === "approved") await activate(tx, student, a.details.university);
  else await notice(tx, student, "Application · " + status);
}
export async function invite(tx: Tx, email: string) {
  requireValue(
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    "Enter a valid email address.",
  );
  const token = randomBytes(32).toString("hex");
  await tx`insert into campus_invites(email,digest,expires) values(${email.toLowerCase()},${digest(token)},now()+interval '7 days')`;
  return token;
}
export async function apply(
  tx: Tx,
  student: number,
  body: Record<string, unknown>,
) {
  const [s] =
    await tx`select full_name,email,phone,university,faculty,study_year from students where id=${student} and active for update`;
  requireValue(
    s && body.terms === "yes",
    "Accept the program terms to continue.",
  );
  const [p] =
    await tx`select student_id from campus_profiles where student_id=${student}`;
  requireValue(!p, "Already registered as an ambassador.");
  if (body.token) {
    const [i] =
      await tx`update campus_invites set accepted=now() where digest=${digest(field(body.token, 64))} and email=${s.email.toLowerCase()} and accepted is null and expires>now() returning id`;
    requireValue(i, "Invitation unavailable for this account.");
    await tx`insert into campus_applications(student_id,status,details) values(${student},'approved',${tx.json({ ...s, terms: "v1", invitation: i.id })}) on conflict(student_id) do update set status='approved',details=excluded.details`;
    await activate(tx, student, s.university);
    return;
  }
  const whatsapp = field(body.whatsapp, 20);
  requireValue(
    /^\+?[\d ]{10,17}$/.test(whatsapp),
    "Enter a valid WhatsApp number.",
  );
  const details = {
    ...s,
    whatsapp,
    channels: field(body.channels, 500),
    motivation: field(body.motivation, 1500),
    experience: field(body.experience, 1000, false),
    social: field(body.social, 500, false),
    terms: "v1",
  };
  await tx`insert into campus_applications(student_id,details) values(${student},${tx.json(details)})`;
}
