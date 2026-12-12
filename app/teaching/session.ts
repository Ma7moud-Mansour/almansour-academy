import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getClient } from "@/db";
import {
  hashToken,
  randomToken,
  verifyPasswordOrDummy,
  secureTokenEquals,
  hashPassword,
} from "../student-auth";
import {
  createVerificationCode,
  hashVerificationCode,
  sendPasswordResetEmail,
} from "../verification-email";

export async function currentInstructor() {
  const token = (await cookies()).get("instructor_session")?.value;
  if (!token) return null;
  const [row] = await getClient()`select p.id,p.name from teaching_sessions s
    join teaching_profiles p on p.account_id=s.teacher
    where s.token_hash=${await hashToken(token)} and s.expires_at>now() and p.status='active'`;
  return row ? { id: Number(row.id), name: String(row.name) } : null;
}

export async function instructorLogin(
  email: string,
  password: string,
  remember: boolean,
) {
  const db = getClient();
  const [account] =
    await db`select a.teacher,a.password_hash,a.password_salt from teaching_profiles p
    join teaching_accounts a on a.teacher=p.account_id where p.email=${email} and p.status='active'`;
  const check = await verifyPasswordOrDummy(
    password,
    account && {
      passwordHash: account.password_hash,
      passwordSalt: account.password_salt,
    },
  );
  if (!account || !check.valid) return null;
  const token = randomToken();
  const maxAge = remember ? 2592000 : 43200;
  const issued = await db.begin(async (tx) => {
    const [row] =
      await tx`select p.id from teaching_profiles p join teaching_accounts a on a.teacher=p.account_id
      where p.id=${account.teacher} and p.status='active' and p.email=${email} and a.password_hash=${account.password_hash} for update of p,a`;
    if (!row) return false;
    await tx`update teaching_accounts set last_login_at=now() where teacher=${row.id}`;
    await tx`insert into teaching_sessions(teacher,token_hash,expires_at)
      values(${row.id},${await hashToken(token)},now()+${maxAge}*interval '1 second')`;
    return true;
  });
  if (!issued) return null;
  const response = NextResponse.json({
    instructor: true,
    message: "تم تسجيل الدخول بنجاح",
  });
  response.cookies.delete("student_session");
  response.cookies.set("instructor_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    ...(remember ? { maxAge } : {}),
  });
  return response;
}

export async function requestInstructorReset(email: string) {
  const db = getClient();
  const code = createVerificationCode();
  const hash = await hashVerificationCode("teacher-reset:" + email, code);
  const [issued] =
    await db`insert into teaching_password_resets(teacher,code_hash,expires_at)
    select account_id,${hash},now()+interval '10 minutes' from teaching_profiles
    where email=${email} and account_id is not null and status='active'
    on conflict(teacher) do update set code_hash=excluded.code_hash,expires_at=excluded.expires_at,sent_at=now(),attempts=0
    where teaching_password_resets.sent_at<=now()-interval '60 seconds' returning teacher`;
  if (!issued) return;
  try {
    const [profile] =
      await db`select name from teaching_profiles where account_id=${issued.teacher} and status='active'`;
    if (profile) await sendPasswordResetEmail(email, profile.name, code);
  } catch {
    await db`delete from teaching_password_resets where teacher=${issued.teacher} and code_hash=${hash}`;
  }
}

export async function resetInstructorPassword(
  email: string,
  code: string,
  password: string,
) {
  const supplied = await hashVerificationCode("teacher-reset:" + email, code);
  return getClient().begin(async (tx) => {
    const [profile] =
      await tx`select account_id from teaching_profiles where email=${email} and account_id is not null and status='active' for update`;
    if (!profile) return false;
    const id = profile.account_id;
    const [reset] =
      await tx`select code_hash from teaching_password_resets where teacher=${id} and attempts<5 and expires_at>clock_timestamp() for update`;
    if (!reset) return false;
    if (!secureTokenEquals(supplied, reset.code_hash)) {
      await tx`update teaching_password_resets set attempts=attempts+1 where teacher=${id}`;
      return false;
    }
    const { hash, salt } = await hashPassword(password);
    await tx`update teaching_accounts set password_hash=${hash},password_salt=${salt},updated_at=now() where teacher=${id}`;
    await tx`delete from teaching_password_resets where teacher=${id}`;
    await tx`delete from teaching_sessions where teacher=${id}`;
    return true;
  });
}
