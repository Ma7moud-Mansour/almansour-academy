import { and, eq, ne } from "drizzle-orm";
import { cookies } from "next/headers";
import { getDb } from "../../../../db";
import { studentSessions, students } from "../../../../db/schema";
import { enforceRateLimit } from "../../../rate-limit";
import { hashPassword, hashToken, verifyPassword } from "../../../student-auth";
import { parseStudentProfile } from "../../../student-profile";
import { getStudent } from "../../../student-session";

export const dynamic = "force-dynamic";

export async function PUT(request: Request) {
  const student = await getStudent();
  if (!student) return unauthorized();

  try {
    const body = await request.json() as Record<string, unknown>;
    const profile = parseStudentProfile(body);
    if ("error" in profile) return Response.json({ error: profile.error }, { status: 400 });

    const [updated] = await getDb().update(students).set({
      ...profile,
      updatedAt: new Date(),
    }).where(eq(students.id, student.id)).returning({
      id: students.id,
      fullName: students.fullName,
      phone: students.phone,
      studyYear: students.studyYear,
      faculty: students.faculty,
      university: students.university,
    });
    if (!updated) return unauthorized();
    return Response.json({ student: updated, message: "تم حفظ بيانات حسابك" });
  } catch (cause) {
    if (databaseCode(cause) === "23505") return Response.json({ error: "رقم الموبايل مستخدم في حساب آخر" }, { status: 409 });
    console.error("Student profile update failed", cause);
    return Response.json({ error: "تعذر حفظ البيانات الآن" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const student = await getStudent();
  if (!student) return unauthorized();
  const limited = enforceRateLimit(request, "account-password", String(student.id), 5, 15 * 60_000);
  if (limited) return limited;

  try {
    const body = await request.json() as Record<string, unknown>;
    const currentPassword = String(body.currentPassword ?? "");
    const newPassword = String(body.newPassword ?? "");
    if (!currentPassword || currentPassword.length > 256) return Response.json({ error: "اكتب كلمة المرور الحالية" }, { status: 400 });
    if (newPassword.length < 10 || newPassword.length > 256) return Response.json({ error: "كلمة المرور الجديدة يجب أن تكون من 10 إلى 256 حرفًا" }, { status: 400 });
    if (currentPassword === newPassword) return Response.json({ error: "اختر كلمة مرور جديدة مختلفة" }, { status: 400 });

    const db = getDb();
    const [credentials] = await db.select({ passwordHash: students.passwordHash, passwordSalt: students.passwordSalt })
      .from(students).where(eq(students.id, student.id)).limit(1);
    if (!credentials || !(await verifyPassword(currentPassword, credentials.passwordSalt, credentials.passwordHash)).valid) {
      return Response.json({ error: "كلمة المرور الحالية غير صحيحة" }, { status: 401 });
    }

    const password = await hashPassword(newPassword);
    const token = (await cookies()).get("student_session")?.value;
    await db.transaction(async (tx) => {
      await tx.update(students).set({ passwordHash: password.hash, passwordSalt: password.salt, updatedAt: new Date() }).where(eq(students.id, student.id));
      if (token) {
        await tx.delete(studentSessions).where(and(eq(studentSessions.studentId, student.id), ne(studentSessions.tokenHash, await hashToken(token))));
      } else {
        await tx.delete(studentSessions).where(eq(studentSessions.studentId, student.id));
      }
    });
    return Response.json({ message: "تم تغيير كلمة المرور وتأمين باقي الجلسات" });
  } catch (cause) {
    console.error("Student password change failed", cause);
    return Response.json({ error: "تعذر تغيير كلمة المرور الآن" }, { status: 500 });
  }
}

export async function DELETE() {
  const student = await getStudent();
  if (!student) return unauthorized();
  const cookieStore = await cookies();
  const token = cookieStore.get("student_session")?.value;
  if (!token) return unauthorized();
  const currentHash = await hashToken(token);
  const removed = await getDb().delete(studentSessions).where(and(
    eq(studentSessions.studentId, student.id),
    ne(studentSessions.tokenHash, currentHash),
  )).returning({ id: studentSessions.id });
  return Response.json({ message: removed.length ? "تم تسجيل الخروج من باقي الأجهزة" : "لا توجد جلسات أخرى مفتوحة" });
}

function unauthorized() {
  return Response.json({ error: "سجل الدخول أولًا" }, { status: 401 });
}

function databaseCode(cause: unknown): string {
  if (!cause || typeof cause !== "object") return "";
  if ("code" in cause) return String(cause.code);
  return "cause" in cause ? databaseCode(cause.cause) : "";
}
