import { and, eq } from "drizzle-orm";
import { requestInstructorReset } from "@/app/teaching/session";
import { getDb, getClient } from "../../../../db";
import { studentPasswordResets, students } from "../../../../db/schema";
import { createVerificationCode, hashVerificationCode, sendPasswordResetEmail, verificationExpiry } from "../../../verification-email";
import { enforceRateLimit } from "../../../rate-limit";

const GENERIC_MESSAGE = "لو البريد مسجل عندنا، هيوصلك كود إعادة التعيين خلال دقائق";
const RESEND_DELAY_MS = 60_000;

export async function POST(request: Request) {
  try {
    const body = await request.json() as Record<string, unknown>;
    const email = String(body.email ?? "").trim().toLowerCase();
    const limited=enforceRateLimit(request,"request-password-reset-ip","*",10,10*60_000)||enforceRateLimit(request,"request-password-reset",email,3,10*60_000);if(limited)return limited;
    if (email.length>255||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ message: GENERIC_MESSAGE });

    const db = getDb();
    const [student] = await db.select({ id: students.id, fullName: students.fullName })
      .from(students).where(and(eq(students.email, email), eq(students.active, true))).limit(1);
    if (!student || (body.instructor === true && (await getClient()`select 1 from teaching_profiles where email=${email} and account_id is not null`).length)) {
      await requestInstructorReset(email);
      return Response.json({ message: GENERIC_MESSAGE });
    }

    const [existing] = await db.select().from(studentPasswordResets).where(eq(studentPasswordResets.studentId, student.id)).limit(1);
    if (existing && existing.lastSentAt.getTime() + RESEND_DELAY_MS > Date.now()) return Response.json({ message: GENERIC_MESSAGE });

    const code = createVerificationCode();
    const values = {
      codeHash: await hashVerificationCode(email, code), expiresAt: verificationExpiry(),
      attempts: 0, lastSentAt: new Date(), updatedAt: new Date(),
    };
    await db.insert(studentPasswordResets).values({ studentId: student.id, ...values })
      .onConflictDoUpdate({ target: studentPasswordResets.studentId, set: values });
    try {
      await sendPasswordResetEmail(email, student.fullName, code);
    } catch (cause) {
      if (existing) {
        await db.update(studentPasswordResets).set({ codeHash: existing.codeHash, expiresAt: existing.expiresAt, attempts: existing.attempts, lastSentAt: existing.lastSentAt, updatedAt: existing.updatedAt }).where(eq(studentPasswordResets.id, existing.id));
      } else {
        await db.delete(studentPasswordResets).where(eq(studentPasswordResets.studentId, student.id));
      }
      throw cause;
    }
    return Response.json({ message: GENERIC_MESSAGE });
  } catch (cause) {
    console.error("Password reset request failed", cause);
    return Response.json({ message: GENERIC_MESSAGE });
  }
}
