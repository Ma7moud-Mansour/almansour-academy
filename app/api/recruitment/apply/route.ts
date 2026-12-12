import { getClient } from "@/db";
import { enforceRateLimit } from "@/app/rate-limit";
import {
  readRecruitmentJson,
  recruitmentErrorResponse,
} from "@/app/recruitment/http";
import {
  recordNotification,
  submitApplication,
} from "@/app/recruitment/service";
import { sendRecruitmentEmail } from "@/app/recruitment/email";
import { recruitmentAbsoluteUrl } from "@/app/recruitment/public-url";

export async function POST(request: Request) {
  const limited = enforceRateLimit(
    request,
    "recruitment-apply",
    "submit",
    8,
    10 * 60 * 1000,
  );
  if (limited) return limited;

  try {
    const body = await readRecruitmentJson(request);
    const result = await getClient().begin((tx) => submitApplication(tx, body));

    let emailDelivery: "sent" | "failed" | "skipped" = "skipped";
    if (!result.duplicateIdempotent && result.statusToken) {
      const statusUrl =
        recruitmentAbsoluteUrl("/status") +
        `?token=${encodeURIComponent(result.statusToken)}&lang=${result.locale}`;
      const isEn = result.locale === "en";
      const subject = isEn
        ? `Application Received (${result.referenceCode}) — El Mansour Campus Ambassadors`
        : `تم استلام طلبك (${result.referenceCode}) — برنامج سفراء أكاديمية المنصور`;

      const paragraphs = isEn
        ? [
            `Hello ${result.firstName}, thank you for applying to the El Mansour Academy Campus Ambassador Program.`,
            "Our recruitment team will carefully review your application and university profile.",
            ...(result.responseTimeEn ? [result.responseTimeEn] : []),
            "Keep the secure verification link below private — you can use it at any time to check your application status.",
          ]
        : [
            `أهلًا ${result.firstName}، شكرًا لتقديمك في برنامج سفراء أكاديمية المنصور.`,
            "سيقوم فريق البرنامج بمراجعة طلبك وبياناتك الجامعية بعناية.",
            ...(result.responseTimeAr ? [result.responseTimeAr] : []),
            "احتفظ برابط المتابعة الآمن أدناه بشكل خاص، ويمكنك استخدامه في أي وقت لمعرفة حالة طلبك.",
          ];

      const delivery = await sendRecruitmentEmail({
        to: result.email,
        subject,
        lang: result.locale,
        title: isEn
          ? "You're one step closer to becoming an El Mansour Ambassador!"
          : "أنت الآن على بُعد خطوة واحدة من أن تصبح سفيرًا لأكاديمية المنصور!",
        paragraphs,
        highlightBox: {
          label: isEn ? "Application Reference Number" : "الرقم المرجعي للطلب",
          value: result.referenceCode,
        },
        ctaLabel: isEn ? "Check Application Status" : "متابعة حالة الطلب",
        ctaUrl: statusUrl,
      });

      emailDelivery = delivery.status;
      await recordNotification(getClient(), {
        applicationId: result.applicationId,
        channel: "email",
        template: "application_received",
        subject,
        bodyPreview: paragraphs[0] ?? subject,
        status: delivery.status,
        errorMessage: delivery.errorMessage,
      }).catch(() => {});
    }

    return Response.json(
      {
        ok: true,
        referenceCode: result.referenceCode,
        firstName: result.firstName,
        status: result.status,
        statusToken: result.statusToken,
        emailDelivery,
        responseTimeAr: result.responseTimeAr,
        responseTimeEn: result.responseTimeEn,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return recruitmentErrorResponse(error);
  }
}
