import { and, eq, lte, or } from "drizzle-orm";
import { getDb } from "../../../../db";
import { pendingStudentRegistrations, students } from "../../../../db/schema";
import { hashPassword } from "../../../student-auth";
import { createVerificationCode, hashVerificationCode, sendVerificationEmail, verificationExpiry } from "../../../verification-email";
import { enforceRateLimit } from "../../../rate-limit";
import { parseStudentProfile } from "../../../student-profile";

export async function POST(request: Request) {
  try {
    const body = await request.json() as Record<string, unknown>;
    const profile = parseStudentProfile(body);
    if ("error" in profile) return error(profile.error, 400);
    const { fullName, phone, studyYear, faculty, university } = profile;
    const email = clean(body.email).toLowerCase();
    const password = String(body.password ?? "");
    const limited=enforceRateLimit(request,"student-signup-ip","*",20,60*60_000)||enforceRateLimit(request,"student-signup",email,5,60*60_000);if(limited)return limited;

    if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return error("البريد الإلكتروني غير صحيح", 400);
    if (password.length < 10 || password.length > 256) return error("كلمة المرور يجب أن تكون من 10 إلى 256 حرفًا", 400);

    const db = getDb();
    const duplicate = await db.select({ email: students.email }).from(students)
      .where(or(eq(students.email, email), phone ? eq(students.phone, phone) : undefined)).limit(1);
    if (duplicate.length) return error(duplicate[0].email === email ? "البريد الإلكتروني مسجل بالفعل" : "رقم الموبايل مسجل بالفعل", 409);

    const [existing] = await db.select({ lastSentAt: pendingStudentRegistrations.lastSentAt })
      .from(pendingStudentRegistrations).where(eq(pendingStudentRegistrations.email, email)).limit(1);
    if (existing && existing.lastSentAt.getTime() > Date.now() - 60_000) return codeAlreadySent(email);

    const passwordData = await hashPassword(password);
    const code = createVerificationCode();
    const codeHash = await hashVerificationCode(email, code);
    const now = new Date();
    const credentials = {
      fullName,
      passwordHash: passwordData.hash,
      passwordSalt: passwordData.salt,
      verificationCodeHash: codeHash,
      verificationExpiresAt: verificationExpiry(),
      verificationAttempts: 0,
      lastSentAt: now,
      updatedAt: now,
    };
    const [pending] = await db.insert(pendingStudentRegistrations)
      .values({ email, phone, studyYear, faculty, university, ...credentials })
      .onConflictDoUpdate({
        target: pendingStudentRegistrations.email,
        set: { ...credentials, phone: phone ?? undefined, studyYear: studyYear ?? undefined, faculty: faculty ?? undefined, university: university ?? undefined },
        setWhere: lte(pendingStudentRegistrations.lastSentAt, new Date(now.getTime() - 60_000)),
      }).returning({ id: pendingStudentRegistrations.id });
    if (!pending) return codeAlreadySent(email);

    try {
      await sendVerificationEmail(email, fullName, code);
    } catch (cause) {
      await db.update(pendingStudentRegistrations).set({ lastSentAt: new Date(0) }).where(and(
        eq(pendingStudentRegistrations.id, pending.id),
        eq(pendingStudentRegistrations.verificationCodeHash, codeHash),
      ));
      throw cause;
    }

    return Response.json({ email, verificationRequired: true, message: "بعتنالك كود تأكيد من 6 أرقام على بريدك الإلكتروني" }, { status: 202 });
  } catch (cause) {
    const databaseError = cause instanceof Error && cause.cause ? cause.cause : cause;
    if (databaseError && typeof databaseError === "object" && "constraint_name" in databaseError &&
      databaseError.constraint_name === "pending_students_phone_unique") {
      return error("رقم الموبايل مسجل بالفعل", 409);
    }
    console.error("Student signup failed", cause);
    return error("تعذر إنشاء الحساب الآن، حاول مرة أخرى", 500);
  }
}

function codeAlreadySent(email: string) {
  return Response.json({ email, verificationRequired: true, message: "الكود اتبعت بالفعل، اكتبه لتأكيد حسابك" }, { status: 202 });
}

const clean = (value: unknown) => String(value ?? "").trim().replace(/\s+/g, " ");
const error = (message: string, status: number) => Response.json({ error: message }, { status });
