import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getClient } from "@/db";
import { readBody } from "@/app/campus/http";
import { ProgramError, requireValue } from "@/app/campus/rules";
import { acceptInvitation } from "@/app/teaching/service";
import {
  hashPassword,
  hashToken,
  randomToken,
  secureTokenEquals,
  verifyPassword,
} from "@/app/student-auth";
import {
  normalizeEgyptianPhone,
  isEgyptianPhone,
  cleanStudentText,
} from "@/app/student-profile";
import {
  createVerificationCode,
  hashVerificationCode,
  sendInstructorCode,
} from "@/app/verification-email";
import { clientIp, enforceRateLimit } from "@/app/rate-limit";

const headers = { "Cache-Control": "private, no-store" };
const fail = (error: string, status = 400) =>
  NextResponse.json({ error }, { status, headers });
const unavailable =
  "الدعوة غير متاحة أو انتهت صلاحيتها. لو فعّلت حسابك قبل كده، سجّل الدخول.";
const minute = 60000;

export async function POST(request: Request) {
  try {
    const body = await readBody(request);
    const { action, token } = body;
    if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token))
      return fail(unavailable, 404);
    if (action !== "open" && action !== "send" && action !== "verify")
      return fail("طلب غير صالح");
    const digest = createHash("sha256").update(token).digest("hex");
    const limited =
      enforceRateLimit(request, "teacher-invitation", "*", 80, 15 * minute) ||
      (action === "send" &&
        enforceRateLimit(request, "teacher-send", digest, 6, 60 * minute)) ||
      (action === "verify" &&
        enforceRateLimit(request, "teacher-code", digest, 15, 15 * minute));
    if (limited) return limited;
    const db = getClient();
    const [offer] =
      await db`select p.id,p.email,p.name,t.id terms,t.notice,t.rate,t.shared,t.budget,t.referral
      from teaching_profiles p join lateral (select * from teaching_terms where teacher=p.id order by starts desc limit 1) t on true
      where p.digest=${digest} and p.status='invited' and p.accepted is null and p.expires>clock_timestamp()`;
    if (!offer) return fail(unavailable, 404);
    const [account] =
      await db`select id,active,email_verified_at,password_hash,password_salt from students where email=${offer.email}`;
    if (account && (!account.active || !account.email_verified_at))
      return fail(
        "الحساب المرتبط بالبريد غير نشط أو غير موثّق. تواصل مع الإدارة.",
        403,
      );
    if (action === "open") {
      const { name, email, terms, notice, rate, shared, budget, referral } =
        offer;
      return NextResponse.json(
        {
          name,
          email,
          terms,
          notice,
          rate,
          shared,
          budget,
          referral,
          existing: Boolean(account),
        },
        { headers },
      );
    }
    if (body.agree !== true)
      return fail("لازم توافق على اتفاق التدريس قبل المتابعة.");
    if (body.terms !== offer.terms || body.existing !== Boolean(account))
      return fail("راجع الاتفاق وبيانات الحساب بعد تحديث الصفحة.", 409);
    const name = cleanStudentText(body.name);
    const password = typeof body.password === "string" ? body.password : "";
    if (name.length < 2 || name.length > 160)
      return fail("اكتب اسم المحاضر بالكامل.");
    if (
      !password ||
      password.length > 256 ||
      (!account && password.length < 10)
    )
      return fail("اكتب كلمة مرور من 10 إلى 256 حرفًا.");
    const phone = normalizeEgyptianPhone(body.phone);
    const faculty = cleanStudentText(body.faculty);
    const university = cleanStudentText(body.university);
    if (!account) {
      if (!isEgyptianPhone(phone)) return fail("اكتب رقم موبايل مصري صحيح.");
      if (
        faculty.length < 2 ||
        faculty.length > 180 ||
        university.length < 2 ||
        university.length > 180
      )
        return fail("اكتب جهة العمل والتخصص.");
      const [used] =
        await db`select 1 from teaching_accounts where phone=${phone}`;
      if (used)
        return fail("رقم الموبايل مرتبط بحساب تاني. راجع الإدارة.", 409);
    } else if (
      !(
        await verifyPassword(
          password,
          account.password_salt,
          account.password_hash,
        )
      ).valid
    ) {
      return fail("كلمة مرور حسابك الحالي غير صحيحة.", 401);
    }
    // Bind the OTP to this invitation and the exact agreement on display.
    const purpose = `instructor:${digest}:${offer.terms}:${account?.id ?? "new"}`;
    if (action === "send") {
      const code = createVerificationCode();
      const hash = await hashVerificationCode(purpose, code);
      const [issued] =
        await db`insert into teaching_invite_codes(teacher,invitation_digest,code_hash,expires_at)
        select id,digest,${hash},least(expires,clock_timestamp()+interval '10 minutes') from teaching_profiles
        where id=${offer.id} and digest=${digest} and status='invited' and expires>clock_timestamp()
        on conflict(teacher) do update set invitation_digest=excluded.invitation_digest,code_hash=excluded.code_hash,
          sent_at=clock_timestamp(),expires_at=excluded.expires_at,attempts=0
        where teaching_invite_codes.invitation_digest<>excluded.invitation_digest
          or teaching_invite_codes.sent_at<=clock_timestamp()-interval '60 seconds'
        returning teacher`;
      if (!issued) {
        const [recent] =
          await db`select 1 from teaching_invite_codes where teacher=${offer.id}
          and invitation_digest=${digest} and expires_at>now() and attempts<5`;
        if (recent)
          return NextResponse.json(
            { sent: false, recent: true },
            { status: 202, headers },
          );
        return fail("انتظر دقيقة قبل طلب كود جديد.", 429);
      }
      try {
        await sendInstructorCode(offer.email, offer.name, code);
      } catch {
        await db`delete from teaching_invite_codes where teacher=${offer.id} and code_hash=${hash}`;
        return fail("تعذر إرسال الكود. حاول مرة أخرى، دعوتك لسه صالحة.", 503);
      }
      return NextResponse.json({ sent: true }, { status: 202, headers });
    }
    const code = String(body.code ?? "").trim();
    if (!/^\d{6}$/.test(code))
      return fail("اكتب رمز التحقق المكوّن من 6 أرقام.");
    const supplied = await hashVerificationCode(purpose, code);
    const session = randomToken();
    const sessionHash = await hashToken(session);
    const maxAge = 12 * 60 * 60;
    const result = await db.begin(async (tx) => {
      const [profile] =
        await tx`select id from teaching_profiles where id=${offer.id} and digest=${digest}
        and status='invited' and accepted is null and expires>clock_timestamp() for update`;
      if (!profile) return fail(unavailable, 410);
      const [challenge] =
        await tx`select code_hash,attempts from teaching_invite_codes
        where teacher=${offer.id} and invitation_digest=${digest} and expires_at>clock_timestamp() for update`;
      if (!challenge)
        return fail("الكود غير متاح أو انتهت صلاحيته. اطلب كود جديد.", 410);
      if (challenge.attempts >= 5)
        return fail("استنفدت المحاولات. اطلب كود جديد.", 429);
      if (!secureTokenEquals(supplied, challenge.code_hash)) {
        await tx`update teaching_invite_codes set attempts=attempts+1 where teacher=${offer.id}`;
        return fail("الكود غير صحيح. راجع آخر رسالة وصلتك.");
      }
      let student: number | null = null;
      if (account) {
        const [current] =
          await tx`select id from students where id=${account.id} and email=${offer.email}
          and active and email_verified_at is not null and password_hash=${account.password_hash} for update`;
        requireValue(
          current,
          "تغيّرت بيانات الحساب. حدّث الصفحة وحاول مرة تانية.",
        );
        student = current.id;
      } else {
        const { hash, salt } = await hashPassword(password);
        await tx`insert into teaching_accounts(teacher,phone,faculty,university,password_hash,password_salt)
          values(${offer.id},${phone},${faculty},${university},${hash},${salt})`;
      }
      await acceptInvitation(tx, student, {
        action: "accept",
        token,
        terms: offer.terms,
        agree: "yes",
        name,
      });
      await tx`delete from teaching_invite_codes where teacher=${offer.id}`;
      if (!account) {
        await tx`insert into teaching_sessions(teacher,token_hash,expires_at) values(${offer.id},${sessionHash},now()+interval '12 hours')`;
      } else
        await tx`insert into student_sessions(student_id,token_hash,expires_at,ip_address,user_agent)
        values(${student},${sessionHash},now()+interval '12 hours',${clientIp(request).slice(0, 64)},${request.headers.get("user-agent")?.slice(0, 1000) ?? null})`;
      return null;
    });
    if (result) return result;
    const response = NextResponse.json({ ok: true }, { headers });
    response.cookies.delete(account ? "instructor_session" : "student_session");
    response.cookies.set(
      account ? "student_session" : "instructor_session",
      session,
      {
        path: "/",
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge,
      },
    );
    return response;
  } catch (err) {
    if (err instanceof ProgramError) return fail(err.message);
    if ((err as { code?: string })?.code === "23505")
      return fail(
        "البريد أو الموبايل مرتبط بحساب موجود. حدّث الصفحة وراجع البيانات.",
        409,
      );
    return fail("تعذر إكمال التفعيل. حاول مرة أخرى.", 500);
  }
}
