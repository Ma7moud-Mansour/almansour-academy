import { getClient } from "@/db";
import { requireApiAdmin } from "@/app/admin-auth";
import { enforceRateLimit } from "@/app/rate-limit";
import {
  parsePositiveIntId,
  readRecruitmentJson,
  recruitmentErrorResponse,
} from "@/app/recruitment/http";
import { saveApplicationEvaluation } from "@/app/recruitment/service";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const admin = await requireApiAdmin(["super_admin", "admin"]);
  if (admin instanceof Response) return admin;

  const limited = enforceRateLimit(
    request,
    "admin-recruitment-eval",
    String(admin.id),
    100,
    60 * 1000,
  );
  if (limited) return limited;

  try {
    const { id } = await context.params;
    const applicationId = parsePositiveIntId(id);
    const body = await readRecruitmentJson(request);

    const evaluation = await getClient().begin((tx) =>
      saveApplicationEvaluation(tx, applicationId, admin.id, body),
    );

    return Response.json(
      { ok: true, evaluation },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return recruitmentErrorResponse(error);
  }
}
