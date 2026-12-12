import { requireApiAdmin } from "@/app/admin-auth";
import { enforceRateLimit } from "@/app/rate-limit";
import {
  parsePositiveIntId,
  recruitmentErrorResponse,
} from "@/app/recruitment/http";
import { getApplicationDetail } from "@/app/recruitment/service";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const admin = await requireApiAdmin(["super_admin", "admin"]);
  if (admin instanceof Response) return admin;

  const limited = enforceRateLimit(
    request,
    "admin-recruitment-detail",
    String(admin.id),
    120,
    60 * 1000,
  );
  if (limited) return limited;

  try {
    const { id } = await context.params;
    const applicationId = parsePositiveIntId(id);
    const detail = await getApplicationDetail(applicationId);
    if (!detail) {
      return Response.json(
        { ok: false, error: "Application not found." },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }
    return Response.json(
      { ok: true, ...detail },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return recruitmentErrorResponse(error);
  }
}
