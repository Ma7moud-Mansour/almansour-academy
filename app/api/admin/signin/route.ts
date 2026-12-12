import { sql } from "drizzle-orm";
import { secretFor, verifyOtp, proof } from "../../../teaching/mfa";
import { eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { adminSessions, admins } from "../../../../db/schema";
import {
  hashPassword,
  hashToken,
  randomToken,
  verifyPasswordOrDummy,
} from "../../../student-auth";
import { enforceRateLimit } from "../../../rate-limit";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const email = String(body.email ?? "")
      .trim()
      .toLowerCase();
    const password = String(body.password ?? "");
    const limited =
      enforceRateLimit(request, "admin-signin-ip", "*", 12, 15 * 60_000) ||
      enforceRateLimit(request, "admin-signin", email, 5, 15 * 60_000);
    if (limited) return limited;
    if (!email || email.length > 255 || !password || password.length > 256) {
      return Response.json(
        { error: "أدخل البريد وكلمة المرور" },
        { status: 400 },
      );
    }
    const db = getDb();

    let [admin] = await db
      .select()
      .from(admins)
      .where(eq(admins.email, email))
      .limit(1);
    if (!admin) {
      const existing = await db.select({ id: admins.id }).from(admins).limit(1);
      const bootstrapEmail =
        process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
      const bootstrapPassword = process.env.ADMIN_BOOTSTRAP_PASSWORD;
      if (
        !existing.length &&
        email === bootstrapEmail &&
        password === bootstrapPassword &&
        password.length >= 12
      ) {
        const passwordData = await hashPassword(password);
        [admin] = await db
          .insert(admins)
          .values({
            fullName: process.env.ADMIN_BOOTSTRAP_NAME?.trim() || "مدير المنصة",
            email,
            role: "super_admin",
            passwordHash: passwordData.hash,
            passwordSalt: passwordData.salt,
          })
          .returning();
      }
    }
    const passwordCheck = await verifyPasswordOrDummy(password, admin);
    if (!admin || !admin.active || !passwordCheck.valid) {
      return Response.json(
        { error: "بيانات الدخول غير صحيحة" },
        { status: 401 },
      );
    }

    const key = admin.role === "super_admin" ? secretFor(admin.email) : null;
    const step = key ? verifyOtp(key, String(body.otp ?? "")) : null;
    if (
      admin.role === "super_admin" &&
      (key || process.env.NODE_ENV === "production") &&
      step === null
    )
      return Response.json(
        { error: "رمز التحقق مطلوب أو غير صحيح" },
        { status: 401 },
      );
    const token = randomToken();
    const maxAge = 12 * 60 * 60;
    const expiresAt = new Date(Date.now() + maxAge * 1000);
    const upgradedPassword = passwordCheck.needsRehash
      ? await hashPassword(password)
      : null;
    await db.transaction(async (tx) => {
      if (step !== null)
        await tx.execute(
          sql`insert into teaching_mfa(admin,step) values(${admin.id},${step})`,
        );
      await tx
        .update(admins)
        .set({
          lastLoginAt: new Date(),
          updatedAt: new Date(),
          ...(upgradedPassword
            ? {
                passwordHash: upgradedPassword.hash,
                passwordSalt: upgradedPassword.salt,
              }
            : {}),
        })
        .where(eq(admins.id, admin.id));
      await tx
        .insert(adminSessions)
        .values({
          adminId: admin.id,
          tokenHash: await hashToken(token),
          expiresAt,
        });
    });
    const response = NextResponse.json({ ok: true });
    response.cookies.set("admin_session", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge,
    });
    if (key)
      response.cookies.set("admin_factor", proof(key, token), {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge,
      });
    return response;
  } catch (cause) {
    if ((cause as { cause?: { code?: string } }).cause?.code === "23505")
      return Response.json({ error: "انتظر رمز تحقق جديد" }, { status: 401 });
    return Response.json({ error: "تعذر تسجيل الدخول الآن" }, { status: 500 });
  }
}
