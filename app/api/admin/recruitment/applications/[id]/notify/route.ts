import { getClient } from "@/db";
import { requireApiAdmin } from "@/app/admin-auth";
import { enforceRateLimit } from "@/app/rate-limit";
import {
  parsePositiveIntId,
  readRecruitmentJson,
  recruitmentErrorResponse,
} from "@/app/recruitment/http";
import {
  getApplicationDetail,
  recordNotification,
} from "@/app/recruitment/service";
import { sendRecruitmentEmail } from "@/app/recruitment/email";
import {
  cleanMultiline,
  cleanText,
  RecruitmentValidationError,
} from "@/app/recruitment/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const admin = await requireApiAdmin(["super_admin", "admin"]);
  if (admin instanceof Response) return admin;

  const limited = enforceRateLimit(
    request,
    "admin-recruitment-notify",
    String(admin.id),
    50,
    60 * 1000,
  );
  if (limited) return limited;

  try {
    const { id } = await context.params;
    const applicationId = parsePositiveIntId(id);
    const body = await readRecruitmentJson(request);

    const subject = cleanText(body.subject, 160);
    const message = cleanMultiline(body.message, 2000);
    if (subject.length < 3 || message.length < 5) {
      throw new RecruitmentValidationError(
        "Notification subject and message are required.",
        { subject: "Required", message: "Required" },
      );
    }

    const detail = await getApplicationDetail(applicationId);
    if (!detail) {
      return Response.json(
        { ok: false, error: "Application not found." },
        { status: 404 },
      );
    }

    const db = getClient();
    const delivery = await sendRecruitmentEmail({
      to: detail.application.email,
      subject,
      lang: detail.application.locale,
      title: subject,
      paragraphs: message.split("\n").filter(Boolean),
    });

    await recordNotification(db, {
      applicationId,
      studentId: detail.application.studentId,
      channel: "email",
      template: "custom_message",
      subject,
      bodyPreview: message,
      status: delivery.status,
      errorMessage: delivery.errorMessage,
      sentByAdminId: admin.id,
    });

    if (detail.application.studentId) {
      await db`
        insert into campus_notices(student_id, message)
        values (${detail.application.studentId}, ${subject + " · " + message.slice(0, 220)})
      `;
    }

    await db`
      insert into audit_logs(admin_id, action, entity_type, entity_id, metadata)
      values (${admin.id}, 'recruitment_notification_sent', 'ambassador_application', ${String(applicationId)}, ${db.json({ subject, deliveryStatus: delivery.status })}::jsonb)
    `;

    return Response.json(
      {
        ok: true,
        deliveryStatus: delivery.status,
        errorMessage: delivery.errorMessage,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return recruitmentErrorResponse(error);
  }
}
