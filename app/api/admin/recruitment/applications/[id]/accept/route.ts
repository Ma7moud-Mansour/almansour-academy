import { getClient } from "@/db";
import { requireApiAdmin } from "@/app/admin-auth";
import { enforceRateLimit } from "@/app/rate-limit";
import {
  parsePositiveIntId,
  readRecruitmentJson,
  recruitmentErrorResponse,
} from "@/app/recruitment/http";
import {
  acceptAndProvisionApplication,
  recordNotification,
} from "@/app/recruitment/service";
import { sendRecruitmentEmail } from "@/app/recruitment/email";
import { SITE_URL } from "@/app/seo";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  // Consequential action: strictly Super Admin only (least-privilege RBAC).
  const admin = await requireApiAdmin(["super_admin"]);
  if (admin instanceof Response) return admin;

  const limited = enforceRateLimit(
    request,
    "admin-recruitment-accept",
    String(admin.id),
    60,
    60 * 1000,
  );
  if (limited) return limited;

  try {
    const { id } = await context.params;
    const applicationId = parsePositiveIntId(id);
    const body = await readRecruitmentJson(request);

    const eligibleCourseIds = Array.isArray(body.eligibleCourseIds)
      ? body.eligibleCourseIds.map(Number)
      : [];

    const result = await getClient().begin((tx) =>
      acceptAndProvisionApplication(tx, applicationId, admin.id, {
        promoCode: typeof body.promoCode === "string" ? body.promoCode : null,
        commissionRatePercent:
          typeof body.commissionRatePercent === "string" ||
          typeof body.commissionRatePercent === "number"
            ? body.commissionRatePercent
            : null,
        discountPercent:
          typeof body.discountPercent === "string" ||
          typeof body.discountPercent === "number"
            ? body.discountPercent
            : null,
        levelId: body.levelId ? Number(body.levelId) : null,
        eligibleCourseIds,
        reason: typeof body.reason === "string" ? body.reason : undefined,
      }),
    );

    const activationUrl = result.activationToken
      ? SITE_URL+"/ambassadors/recruit/activate" +
        `?token=${encodeURIComponent(result.activationToken)}&lang=${result.locale}`
      : null;

    let emailWarning = "";
    if (!result.alreadyProvisioned) {
      const isEn = result.locale === "en";
      const firstName = result.fullName.split(/\s+/)[0] ?? result.fullName;
      const subject = isEn
        ? `Congratulations! Welcome to El Mansour Campus Ambassadors (${result.promoCode})`
        : `مبروك! تم قبولك في برنامج سفراء أكاديمية المنصور (${result.promoCode})`;

      const ctaUrl =
        activationUrl ?? `${SITE_URL}/ambassador/dashboard?lang=${result.locale}`;
      const ctaLabel = activationUrl
        ? isEn
          ? "Activate Your Ambassador Account"
          : "تفعيل حساب السفير الخاص بك"
        : isEn
          ? "Open Your Ambassador Dashboard"
          : "الدخول إلى لوحة السفير";

      const paragraphs = activationUrl
        ? isEn
          ? [
              `Congratulations ${firstName}! Your application to join the El Mansour Academy Campus Ambassador Program has been accepted.`,
              `Your Ambassador ID is ${result.ambassadorUid} and your personal promotional code is ${result.promoCode}.`,
              "Use the secure activation link below to set your password and activate your ambassador account.",
            ]
          : [
              `مبروك ${firstName}! تم قبول طلبك للانضمام إلى برنامج سفراء أكاديمية المنصور.`,
              `معرّف السفير الخاص بك هو ${result.ambassadorUid} وكود الترويج الشخصي هو ${result.promoCode}.`,
              "استخدم رابط التفعيل الآمن أدناه لإنشاء كلمة المرور وتفعيل حساب السفير والوصول إلى لوحتك.",
            ]
        : isEn
          ? [
              `Congratulations ${firstName}! Your application has been accepted and linked to your existing El Mansour Academy account.`,
              `Your Ambassador ID is ${result.ambassadorUid} and your personal promotional code is ${result.promoCode}.`,
              "You can now access your Ambassador Dashboard right away.",
            ]
          : [
              `مبروك ${firstName}! تم قبول طلبك وربط صلاحية السفير بحسابك الحالي في أكاديمية المنصور.`,
              `معرّف السفير الخاص بك هو ${result.ambassadorUid} وكود الترويج الشخصي هو ${result.promoCode}.`,
              "يمكنك الآن الدخول مباشرة إلى لوحة السفير ومتابعة أدائك.",
            ];

      const delivery = await sendRecruitmentEmail({
        to: result.email,
        subject,
        lang: result.locale,
        title: isEn
          ? "Welcome to El Mansour Campus Ambassadors!"
          : "أهلًا بك في فريق سفراء أكاديمية المنصور!",
        paragraphs,
        highlightBox: {
          label: isEn ? "Personal Promotional Code" : "كود الترويج الشخصي",
          value: result.promoCode,
        },
        ctaLabel,
        ctaUrl,
      });

      await recordNotification(getClient(), {
        applicationId,
        studentId: result.studentId,
        channel: "email",
        template: "accepted_onboarding",
        subject,
        bodyPreview: paragraphs.join(" "),
        status: delivery.status,
        errorMessage: delivery.errorMessage,
        sentByAdminId: admin.id,
      }).catch(() => {});

      if (delivery.status === "failed") {
        emailWarning =
          "Ambassador accepted & provisioned, but onboarding email failed to deliver.";
      }
    }

    return Response.json(
      {
        ok: true,
        result: {
          ...result,
          activationUrl,
        },
        warning: emailWarning || undefined,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return recruitmentErrorResponse(error);
  }
}
