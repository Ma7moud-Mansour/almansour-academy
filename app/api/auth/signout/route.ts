import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { getDb, getClient } from "../../../../db";
import { studentSessions } from "../../../../db/schema";
import { hashToken } from "../../../student-auth";

export async function POST() {
  const cookieStore = await cookies();
  const teacher = cookieStore.get("instructor_session")?.value;
  if (teacher) {
    await getClient()`delete from teaching_sessions where token_hash=${await hashToken(teacher)}`;
    cookieStore.delete("instructor_session");
  }
  const token = cookieStore.get("student_session")?.value;
  if (token) await getDb().delete(studentSessions).where(eq(studentSessions.tokenHash, await hashToken(token)));
  cookieStore.delete("student_session");
  return new Response(null, { status: 303, headers: { Location: "/" } });
}
