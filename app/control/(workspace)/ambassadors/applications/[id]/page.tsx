import { notFound } from "next/navigation";
import { platformManagers, requireControlAdmin } from "../../../../control-access";
import { getApplicationDetail } from "@/app/recruitment/service";
import "@/app/recruitment/recruitment.css";
import "@/app/campus/campus.css";
import ApplicationDetailClient from "./application-detail-client";

export const dynamic = "force-dynamic";

export default async function ControlRecruitmentApplicationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const admin = await requireControlAdmin(platformManagers);
  const { id } = await params;
  const applicationId = Number(id);
  if (!Number.isInteger(applicationId) || applicationId <= 0) notFound();

  const detail = await getApplicationDetail(applicationId);
  if (!detail) notFound();

  const toIso = (d: unknown) =>
    d instanceof Date ? d.toISOString() : d ? String(d) : null;

  return (
    <div className="campus-admin">
      <ApplicationDetailClient
        isSuperAdmin={admin.role === "super_admin"}
        detail={{
          ...detail,
          application: {
            ...detail.application,
            interviewScheduledAt: toIso(detail.application.interviewScheduledAt),
            provisionedAt: toIso(detail.application.provisionedAt),
            submittedAt: toIso(detail.application.submittedAt) ?? "",
            updatedAt: toIso(detail.application.updatedAt) ?? "",
          },
          evaluation: detail.evaluation
            ? {
                ...detail.evaluation,
                reviewedAt: toIso(detail.evaluation.reviewedAt),
              }
            : null,
          notes: detail.notes.map((n) => ({
            ...n,
            createdAt: toIso(n.createdAt) ?? "",
          })),
          history: detail.history.map((h) => ({
            ...h,
            createdAt: toIso(h.createdAt) ?? "",
          })),
          notifications: detail.notifications.map((n) => ({
            ...n,
            createdAt: toIso(n.createdAt) ?? "",
          })),
          invitation: detail.invitation
            ? {
                ...detail.invitation,
                expiresAt: toIso(detail.invitation.expiresAt) ?? "",
                activatedAt: toIso(detail.invitation.activatedAt),
              }
            : null,
        }}
      />
    </div>
  );
}
