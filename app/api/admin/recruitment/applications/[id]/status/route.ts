import { getClient } from "@/db";
import { requireApiAdmin } from "@/app/admin-auth";
import { enforceRateLimit } from "@/app/rate-limit";
import {
  parsePositiveIntId,
  readRecruitmentJson,
  recruitmentErrorResponse,
} from "@/app/recruitment/http";
import {
  recordNotification,
  transitionApplicationStatus,
} from "@/app/recruitment/service";
import { sendRecruitmentEmail } from "@/app/recruitment/email";
import { STATUS_LABELS } from "@/app/recruitment/constants";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const admin = await requireApiAdmin(["super_admin", "admin"]);
  if (admin instanceof Response) return admin;

  const limited = enforceRateLimit(
    request,
    "admin-recruitment-status",
    String(admin.id),
    100,
    60 * 1000,
  );
  if (limited) return limited;

  try {
    const { id } = await context.params;
    const applicationId = parsePositiveIntId(id);
    const body = await readRecruitmentJson(request);

    const result = await getClient().begin((tx) =>
      transitionApplicationStatus(tx, applicationId, admin.id, {
        status: String(body.status ?? ""),
        reason: typeof body.reason === "string" ? body.reason : undefined,
        infoRequestMessage:
          typeof body.infoRequestMessage === "string"
            ? body.infoRequestMessage
            : undefined,
        interviewScheduledAt:
          typeof body.interviewScheduledAt === "string"
            ? body.interviewScheduledAt
            : undefined,
        interviewNotes:
          typeof body.interviewNotes === "string"
            ? body.interviewNotes
            : undefined,
      }),
    );

    let emailWarning = "";
    const shouldNotify = body.notifyApplicant !== false &&
      ["ADDITIONAL_INFORMATION_REQUIRED", "INTERVIEW_REQUIRED", "REJECTED", "SHORTLISTED"].includes(
        result.newStatus,
      );

    if (shouldNotify) {
      const isEn = result.locale === "en";
      const label = STATUS_LABELS[result.newStatus][isEn ? "en" : "ar"];
      const subject = isEn
        ? `Application Update (${result.referenceCode}): ${label}`
        : `تحديث حول طلبك (${result.referenceCode}): ${label}`;
      const paragraphs = isEn
        ? [
            `Hello ${result.fullName.split(/\s+/)[0]}, your El Mansour Campus Ambassador application status has been updated to: ${label}.`,
            ...(result.infoRequestMessage
              ? [`Requested details: ${result.infoRequestMessage}`]
              : []),
            ...(result.interviewScheduledAt
              ? [`Scheduled interview: ${new Date(result.interviewScheduledAt).toLocaleString("en-GB", { timeZone: "Africa/Cairo" })} (Cairo time)`]
              : []),
          ]
        : [
            `مرحبًا ${result.fullName.split(/\s+/)[0]}، تم تحديث حالة طلبك في برنامج سفراء أكاديمية المنصور إلى: ${label}.`,
            ...(result.infoRequestMessage
              ? [`المعلومات المطلوبة: ${result.infoRequestMessage}`]
              : []),
            ...(result.interviewScheduledAt
              ? [`موعد المقابلة: ${new Date(result.interviewScheduledAt).toLocaleString("ar-EG", { timeZone: "Africa/Cairo" })} (بتوقيت القاهرة)`]
              : []),
          ];

      const delivery = await sendRecruitmentEmail({
        to: result.email,
        subject,
        lang: result.locale,
        title: label,
        paragraphs,
      });

      await recordNotification(getClient(), {
        applicationId,
        studentId: result.studentId,
        channel: "email",
        template:
          result.newStatus === "ADDITIONAL_INFORMATION_REQUIRED"
            ? "info_requested"
            : result.newStatus === "INTERVIEW_REQUIRED"
              ? "interview_scheduled"
              : "status_update",
        subject,
        bodyPreview: paragraphs.join(" "),
        status: delivery.status,
        errorMessage: delivery.errorMessage,
        sentByAdminId: admin.id,
      }).catch(() => {});

      if (delivery.status === "failed") {
        emailWarning =
          "Status saved, but email notification could not be delivered.";
      }
    }

    return Response.json(
      { ok: true, result, warning: emailWarning || undefined },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return recruitmentErrorResponse(error);
  }
}
