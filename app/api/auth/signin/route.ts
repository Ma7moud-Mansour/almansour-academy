import { eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { studentSessions, students } from "../../../../db/schema";
import { hashPassword, hashToken, randomToken, verifyPassword } from "../../../student-auth";
import { NextResponse } from "next/server";
import { enforceRateLimit } from "../../../rate-limit";

export async function POST(request: Request) {
  try {
    const body = await request.json() as Record<string, unknown>;
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const limited=enforceRateLimit(request,"student-signin",email,5,15*60_000);if(limited)return limited;
    if (!email || email.length>255 || !password || password.length > 256) return Response.json({ error: "أدخل بريدًا وكلمة مرور صحيحين" }, { status: 400 });
    const db = getDb();
    const [student] = await db.select().from(students).where(eq(students.email, email)).limit(1);
    const passwordCheck = student ? await verifyPassword(password, student.passwordSalt, student.passwordHash) : { valid: false, needsRehash: false };
    if (!student || !student.active || !passwordCheck.valid) {
      return Response.json({ error: "البريد الإلكتروني أو كلمة المرور غير صحيحة" }, { status: 401 });
    }
    if (!student.emailVerifiedAt) {
      return Response.json({ error: "لازم تأكد بريدك الإلكتروني قبل تسجيل الدخول" }, { status: 403 });
    }

    const token = randomToken();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const upgradedPassword = passwordCheck.needsRehash ? await hashPassword(password) : null;
    await db.transaction(async (tx) => {
      await tx.insert(studentSessions).values({ studentId: student.id, tokenHash: await hashToken(token), expiresAt, ipAddress: request.headers.get("x-forwarded-for"), userAgent: request.headers.get("user-agent") });
      await tx.update(students).set({ lastLoginAt: new Date(), updatedAt: new Date(), ...(upgradedPassword ? { passwordHash: upgradedPassword.hash, passwordSalt: upgradedPassword.salt } : {}) }).where(eq(students.id, student.id));
    });
    const response = NextResponse.json({ message: "تم تسجيل الدخول بنجاح", student: { id: student.id, fullName: student.fullName } });
    response.cookies.set("student_session", token, {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
      path: "/", maxAge: 30 * 24 * 60 * 60,
    });
    return response;
  } catch (cause) {
    console.error("Student signin failed", cause);
    return Response.json({ error: "تعذر تسجيل الدخول الآن" }, { status: 500 });
  }
}
