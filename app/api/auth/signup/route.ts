import { eq, or } from "drizzle-orm";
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
    const duplicate = await db.select({ email: students.email, phone: students.phone })
      .from(students).where(or(eq(students.email, email), eq(students.phone, phone))).limit(1);
    if (duplicate.length) return error(duplicate[0].email === email ? "البريد الإلكتروني مسجل بالفعل" : "رقم الموبايل مسجل بالفعل", 409);

    const [existingPending] = await db.select({ email: pendingStudentRegistrations.email, lastSentAt: pendingStudentRegistrations.lastSentAt })
      .from(pendingStudentRegistrations).where(or(eq(pendingStudentRegistrations.email, email), eq(pendingStudentRegistrations.phone, phone))).limit(1);
    if (existingPending) {
      const waitSeconds = Math.ceil((existingPending.lastSentAt.getTime() + 60_000 - Date.now()) / 1000);
      if (waitSeconds > 0 && existingPending.email === email) {
        return Response.json({ email, verificationRequired: true, message: "الكود اتبعت بالفعل، اكتبه لتأكيد حسابك" }, { status: 202 });
      }
      if (waitSeconds > 0) return error(`استنى ${waitSeconds} ثانية قبل طلب كود جديد`, 429);
    }

    const passwordData = await hashPassword(password);
    const code = createVerificationCode();
    const codeHash = await hashVerificationCode(email, code);
    await db.delete(pendingStudentRegistrations).where(or(eq(pendingStudentRegistrations.email, email), eq(pendingStudentRegistrations.phone, phone)));
    const [pending] = await db.insert(pendingStudentRegistrations).values({
      fullName, email, phone, studyYear, faculty, university,
      passwordHash: passwordData.hash, passwordSalt: passwordData.salt,
      verificationCodeHash: codeHash, verificationExpiresAt: verificationExpiry(), lastSentAt: new Date(),
    }).returning({ id: pendingStudentRegistrations.id });

    try {
      await sendVerificationEmail(email, fullName, code);
    } catch (cause) {
      await db.delete(pendingStudentRegistrations).where(eq(pendingStudentRegistrations.id, pending.id));
      throw cause;
    }

    return Response.json({ email, verificationRequired: true, message: "بعتنالك كود تأكيد من 6 أرقام على بريدك الإلكتروني" }, { status: 202 });
  } catch (cause) {
    console.error("Student signup failed", cause);
    return error("تعذر إنشاء الحساب الآن، حاول مرة أخرى", 500);
  }
}

const clean = (value: unknown) => String(value ?? "").trim().replace(/\s+/g, " ");
const error = (message: string, status: number) => Response.json({ error: message }, { status });
