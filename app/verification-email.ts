import { timed } from "./performance.ts";
const CODE_TTL_MINUTES = 10;

export function createVerificationCode() {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return String(values[0] % 1_000_000).padStart(6, "0");
}

export function verificationExpiry() {
  return new Date(Date.now() + CODE_TTL_MINUTES * 60 * 1000);
}

export function hashVerificationCode(email: string, code: string) {
  const secret = process.env.AUTH_CODE_SECRET?.trim();
  if ((!secret || secret.length < 32) && process.env.NODE_ENV === "production") throw new Error("AUTH_CODE_SECRET must contain at least 32 characters");
  return hmacToken(secret || "almansour-local-development-only", `${email.toLowerCase()}:${code}`);
}

async function hmacToken(secret: string, value: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
  let binary = "";
  signature.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export async function sendVerificationEmail(email: string, fullName: string, code: string) {
  return sendCodeEmail(email, "كود تأكيد حسابك في أكاديمية المنصور", verificationEmailHtml(fullName, code), `أهلاً ${fullName}، كود تأكيد حسابك هو: ${code}. الكود صالح لمدة ${CODE_TTL_MINUTES} دقائق.`);
}

export async function sendPasswordResetEmail(email: string, fullName: string, code: string) {
  return sendCodeEmail(email, "كود إعادة تعيين كلمة المرور", passwordResetEmailHtml(fullName, code), `أهلاً ${fullName}، كود إعادة تعيين كلمة المرور هو: ${code}. الكود صالح لمدة ${CODE_TTL_MINUTES} دقائق.`);
}

export async function sendCampusEmail(email: string, status: string) {
  const message = "Campus ambassador application · " + status;
  return sendCodeEmail(email, message, "<p>" + escapeHtml(message) + "</p>", message);
}

export async function sendInstructorInvitation(email: string, name: string, link: string, expiresAt: string) {
  const expiry = new Intl.DateTimeFormat("ar-EG", {
    dateStyle: "long", timeStyle: "short", timeZone: "Africa/Cairo",
  }).format(new Date(expiresAt));
  const subject = "دعوة للانضمام إلى فريق التدريس في أكاديمية المنصور";
  const greeting = `مرحبًا بك، ${name}`;
  const welcome = "يسرّنا دعوتك للانضمام إلى فريق المحاضرين في أكاديمية المنصور. نتطلّع إلى أن تشارك طلابنا خبرتك من خلال دوراتك على المنصة.";
  const heading = "كيف تُفعّل حساب المحاضر؟";
  const steps = [
    "افتح الدعوة وراجع اتفاق التدريس.",
    "أكمل بياناتك واختر كلمة مرور. إذا كان لديك حساب بهذا البريد، استخدم كلمة مرورك الحالية.",
    "أدخل رمز التحقق الذي سنرسله إلى هذا البريد لتنتقل مباشرةً إلى لوحة المحاضر.",
  ];
  const footer = "هذه الدعوة خاصة بك. يُرجى عدم مشاركة الرابط.";
  const url = escapeHtml(link);
  const logo = escapeHtml(new URL("/almansour-logo.webp", link).href);
  const numbers = ["١", "٢", "٣"];
  const html = `<!doctype html><html lang="ar" dir="rtl"><head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <style>@media(max-width:520px){.content{padding:20px!important;font-size:15px!important}h1{font-size:22px!important}.expiry{display:block}}</style>
    </head><body style="margin:0;background:#f1f4f8;padding:16px 8px">
    <div dir="rtl" style="max-width:600px;margin:auto;background:#fff;border:1px solid #dde5ef;border-radius:18px;text-align:center;color:#263e60;font:16px/1.8 'Segoe UI',Tahoma,Arial,sans-serif">
      <div style="padding:22px"><img width="160" src="${logo}" alt="أكاديمية المنصور" style="display:block;margin:auto"></div>
      <div style="background-color:#082759;background-image:radial-gradient(circle at left center,#ffffff16 0 7%,transparent 7% 9%,#ffffff0a 9% 12%,transparent 12%),radial-gradient(circle at right center,#ffffff16 0 7%,transparent 7% 9%,#ffffff0a 9% 12%,transparent 12%);padding:22px 10px 26px">
        <b style="color:#ffc15e;font-size:15px">دعوة شخصية للتدريس</b>
        <h1 style="margin:4px 0 0;color:#fff;font-size:27px;line-height:1.45">انضم إلى فريق أكاديمية المنصور</h1>
      </div>
      <div class="content" style="padding:24px 38px 22px;text-align:right">
        <h2 style="margin:0;font-size:20px;color:#082759">${escapeHtml(greeting)}</h2>
        <p style="margin:6px 0 18px">${welcome}</p>
        <div style="border-top:1px solid #e4e9f0;padding-top:14px"><b>${heading}</b></div>
        <table role="presentation" width="100%" dir="rtl" cellpadding="0" cellspacing="0" style="font:inherit;color:inherit;text-align:right">
          ${steps.map((step, i) => `<tr>
            <td width="40" valign="top" style="padding-top:9px"><div style="width:28px;border-radius:50%;background:#fff2dc;color:#904700;text-align:center;font-weight:bold;line-height:28px">${numbers[i]}</div></td>
            <td style="padding-top:9px">${step}</td></tr>`).join("")}
        </table>
        <a href="${url}" style="display:block;margin:24px 0 12px;background:#082759;color:#fff;font-size:18px;font-weight:bold;line-height:50px;text-align:center;text-decoration:none;border-radius:10px;border-bottom:4px solid #ec950e">فتح دعوة التدريس</a>
        <div style="text-align:center;font-size:14px;color:#52647c">تنتهي صلاحية الدعوة في <strong class="expiry" style="color:#082759">${expiry} بتوقيت القاهرة</strong><br>${footer}</div>
      </div>
      <div style="background:#f8fafc;border-radius:0 0 18px 18px;border-top:1px solid #e5eaf1;padding:14px;font-size:14px;color:#52647c">
        إذا لم يعمل الزر، <a href="${url}" style="color:#164e90">افتح الدعوة من هنا</a>.
        <div style="font-size:13px;margin-top:4px"><b style="color:#082759">إدارة أكاديمية المنصور</b> &nbsp; · &nbsp; elmansour.online</div>
      </div>
    </div></body></html>`;
  const text = [subject, greeting, welcome, heading, ...steps.map((step, i) => `${numbers[i]}. ${step}`),
    link, `تنتهي صلاحية الدعوة في ${expiry} بتوقيت القاهرة`, footer, "إدارة أكاديمية المنصور"].join("\n\n");
  return sendCodeEmail(email, subject, html, text, AbortSignal.timeout(10000));
}

export async function sendInstructorCode(email: string, name: string, code: string) {
  return sendCodeEmail(email, "رمز تفعيل حساب المحاضر في أكاديمية المنصور",
    verificationEmailHtml(name, code, "لتفعيل حساب المحاضر"),
    "رمز تفعيل حساب المحاضر هو " + code + ". صالح لمدة 10 دقائق. لا تشاركه مع أي شخص.", AbortSignal.timeout(10000));
}

async function sendCodeEmail(email: string, subject: string, html: string, text: string, signal?: AbortSignal) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) throw new Error("Resend is not configured");

  const response = await timed("mail.delivery", () => fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: signal ?? AbortSignal.timeout(10000),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject, html, text,
    }),
  }));

  if (!response.ok) {
    console.error("Resend email failed", response.status);
    throw new Error("Verification email could not be sent");
  }
}

function passwordResetEmailHtml(fullName: string, code: string) {
  const safeName = escapeHtml(fullName);
  return `<!doctype html><html lang="ar" dir="rtl"><body style="margin:0;background:#f4f6fb;font-family:Arial,sans-serif;color:#14213d"><div style="max-width:560px;margin:32px auto;background:#fff;border-radius:16px;padding:32px"><h1 style="font-size:24px;margin:0 0 16px">أهلاً ${safeName}</h1><p style="font-size:16px;line-height:1.8">استخدم الكود التالي لإعادة تعيين كلمة المرور:</p><div dir="ltr" style="font-size:34px;font-weight:700;letter-spacing:10px;text-align:center;background:#f0f4ff;border-radius:12px;padding:18px;margin:24px 0">${code}</div><p style="font-size:14px;color:#667085">الكود صالح لمدة ${CODE_TTL_MINUTES} دقائق. لو لم تطلب تغيير كلمة المرور، تجاهل الرسالة ولن يتغير حسابك.</p></div></body></html>`;
}

function verificationEmailHtml(fullName: string, code: string, purpose = "لتأكيد بريدك وإنشاء حسابك") {
  const safeName = escapeHtml(fullName);
  return `<!doctype html><html lang="ar" dir="rtl"><body style="margin:0;background:#f4f6fb;font-family:Arial,sans-serif;color:#14213d"><div style="max-width:560px;margin:32px auto;background:#fff;border-radius:16px;padding:32px"><h1 style="font-size:24px;margin:0 0 16px">أهلاً ${safeName}</h1><p style="font-size:16px;line-height:1.8">استخدم الكود التالي ${purpose} في أكاديمية المنصور:</p><div dir="ltr" style="font-size:34px;font-weight:700;letter-spacing:10px;text-align:center;background:#f0f4ff;border-radius:12px;padding:18px;margin:24px 0">${code}</div><p style="font-size:14px;color:#667085">الكود صالح لمدة ${CODE_TTL_MINUTES} دقائق. لو لم تطلب إنشاء الحساب، تجاهل الرسالة.</p></div></body></html>`;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[char] ?? char);
}
