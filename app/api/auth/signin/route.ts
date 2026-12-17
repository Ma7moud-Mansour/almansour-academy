import { timed, markRole, transaction } from "../../../performance";
import { and, eq, isNotNull } from "drizzle-orm";
import { instructorLogin } from "@/app/teaching/session";
import { getDb, getClient } from "../../../../db";
import { studentSessions, students } from "../../../../db/schema";
import { hashPassword, hashToken, randomToken, verifyPasswordOrDummy } from "../../../student-auth";
import { NextResponse } from "next/server";
import { clientIp, enforceRateLimit } from "../../../rate-limit";

const REMEMBERED_SESSION_SECONDS = 30 * 24 * 60 * 60;
const SESSION_SESSION_SECONDS = 12 * 60 * 60;

export async function POST(request: Request) {
  try {
    const body = await request.json() as Record<string, unknown>;
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const rememberMe = body.rememberMe === true || body.rememberMe === "on";
    const limited=enforceRateLimit(request,"student-signin-ip","*",15,15*60_000)||enforceRateLimit(request,"student-signin",email,5,15*60_000);if(limited)return limited;
    if (!email || email.length>255 || !password || password.length > 256) return Response.json({ error: "أدخل بريدًا وكلمة مرور صحيحين" }, { status: 400 });
    const db = getDb();
    const [student] = await timed("db.account", async () => db.select({
      id: students.id, fullName: students.fullName, active: students.active,
      passwordSalt: students.passwordSalt, passwordHash: students.passwordHash,
      emailVerifiedAt: students.emailVerifiedAt,
    }).from(students).where(eq(students.email, email)).limit(1));
    if (!student || body.instructor === true) {
      const login = await instructorLogin(email, password, rememberMe);
      if (login) return login;
      if (!student || !(await getClient()`select 1 from teaching_profiles where student=${student.id} and status='active'`).length)
        return Response.json({error:"البريد الإلكتروني أو كلمة المرور غير صحيحة"},{status:401});
    }
    const passwordCheck = await timed("auth.derive", () => verifyPasswordOrDummy(password, student));
    if (!student || !student.active || !passwordCheck.valid) {
      return Response.json({ error: "البريد الإلكتروني أو كلمة المرور غير صحيحة" }, { status: 401 });
    }
    if (!student.emailVerifiedAt) {
      return Response.json({ error: "لازم تأكد بريدك الإلكتروني قبل تسجيل الدخول" }, { status: 403 });
    }

    const token = randomToken();
    const maxAge = rememberMe ? REMEMBERED_SESSION_SECONDS : SESSION_SESSION_SECONDS;
    const expiresAt = new Date(Date.now() + maxAge * 1000);
    const upgradedPassword = passwordCheck.needsRehash ? await hashPassword(password) : null;
    const tokenHash = await hashToken(token);
    const issued = await transaction((acquired) => db.transaction(async (tx) => {
      acquired();
      // Serialize session issuance with account suspension and password changes.
      const [current] = await tx.update(students).set({
        lastLoginAt: new Date(), updatedAt: new Date(),
        ...(upgradedPassword ? { passwordHash: upgradedPassword.hash, passwordSalt: upgradedPassword.salt } : {}),
      }).where(and(
        eq(students.id, student.id), eq(students.active, true),
        eq(students.email, email), isNotNull(students.emailVerifiedAt),
        eq(students.passwordHash, student.passwordHash),
      )).returning({ id: students.id });
      if (!current) return false;
      await tx.insert(studentSessions).values({ studentId: student.id, tokenHash, expiresAt, ipAddress: clientIp(request), userAgent: request.headers.get("user-agent")?.slice(0, 1000) });
      return true;
    }));
    if (!issued) return Response.json({ error: "تعذر تسجيل الدخول، حاول مرة أخرى" }, { status: 401 });
    markRole("student");
    const response = NextResponse.json({ message: "تم تسجيل الدخول بنجاح", student: { id: student.id, fullName: student.fullName } });
    response.cookies.set("student_session", token, {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
      path: "/", ...(rememberMe ? { maxAge } : {}),
    });
    response.cookies.delete("instructor_session");
    return response;
  } catch {
    console.error("Student signin failed");
    return Response.json({ error: "تعذر تسجيل الدخول الآن" }, { status: 500 });
  }
}
