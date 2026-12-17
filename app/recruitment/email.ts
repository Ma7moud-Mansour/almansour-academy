import { timed } from "../performance.ts";
import type { RecruitmentLang } from "./constants.ts";

export type EmailDeliveryResult = {
  status: "sent" | "failed" | "skipped";
  errorMessage: string | null;
};

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[char] ?? char,
  );
}

function wrapEmailHtml(lang: RecruitmentLang, title: string, bodyHtml: string) {
  const dir = lang === "en" ? "ltr" : "rtl";
  return `<!doctype html>
<html lang="${lang}" dir="${dir}">
<body style="margin:0;padding:24px;background:#faf8f3;font-family:Tajawal,Arial,sans-serif;color:#082759">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #dbe2e8;border-radius:16px;padding:32px">
    <div style="border-bottom:2px solid #e88a00;padding-bottom:14px;margin-bottom:22px">
      <strong style="font-size:20px;color:#082759">${lang === "en" ? "El Mansour Academy — Campus Ambassadors" : "أكاديمية المنصور — برنامج سفراء الجامعات"}</strong>
    </div>
    <h1 style="font-size:22px;margin:0 0 16px;color:#082759">${escapeHtml(title)}</h1>
    ${bodyHtml}
    <hr style="border:0;border-top:1px solid #edf0f4;margin:24px 0" />
    <p style="font-size:12px;color:#52647c;margin:0">
      ${lang === "en" ? "El Mansour Academy · Official Campus Ambassador Recruitment" : "أكاديمية المنصور · البوابة الرسمية لتوظيف سفراء الجامعات"}
    </p>
  </div>
</body>
</html>`;
}

export async function sendRecruitmentEmail(params: {
  to: string;
  subject: string;
  lang: RecruitmentLang;
  title: string;
  paragraphs: string[];
  ctaLabel?: string;
  ctaUrl?: string;
  highlightBox?: { label: string; value: string };
}): Promise<EmailDeliveryResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim();
  if (!apiKey || !from) {
    return { status: "skipped", errorMessage: "Email service not configured" };
  }

  const bodyParts = params.paragraphs.map(
    (p) =>
      `<p style="font-size:15px;line-height:1.8;color:#273b56;margin:0 0 14px">${escapeHtml(p)}</p>`,
  );

  if (params.highlightBox) {
    bodyParts.push(
      `<div style="background:#f4f6f9;border:1px solid #dbe2e8;border-radius:12px;padding:16px;margin:18px 0">
        <div style="font-size:12px;color:#52647c;margin-bottom:4px">${escapeHtml(params.highlightBox.label)}</div>
        <div dir="ltr" style="font-size:18px;font-weight:700;color:#082759;word-break:break-all">${escapeHtml(params.highlightBox.value)}</div>
      </div>`,
    );
  }

  if (params.ctaLabel && params.ctaUrl) {
    bodyParts.push(
      `<p style="margin:22px 0"><a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;background:#a95200;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:10px">${escapeHtml(params.ctaLabel)}</a></p>`,
    );
  }

  const html = wrapEmailHtml(params.lang, params.title, bodyParts.join(""));
  const text = [
    params.title,
    "",
    ...params.paragraphs,
    params.highlightBox
      ? `${params.highlightBox.label}: ${params.highlightBox.value}`
      : "",
    params.ctaUrl ? `${params.ctaLabel ?? "Link"}: ${params.ctaUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const response = await timed("mail.delivery", () => fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html,
        text,
      }),
    }));
    if (!response.ok) {
      const details = (await response.text()).slice(0, 300);
      console.error("Recruitment email delivery failed:", response.status);
      return {
        status: "failed",
        errorMessage: `HTTP ${response.status}: ${details}`,
      };
    }
    return { status: "sent", errorMessage: null };
  } catch (error) {
    const message =
      error instanceof Error ? error.message.slice(0, 240) : "Network failure";
    console.error("Recruitment email delivery failed", error instanceof Error && error.name === "TimeoutError" ? "timeout" : "network");
    return { status: "failed", errorMessage: message };
  }
}
