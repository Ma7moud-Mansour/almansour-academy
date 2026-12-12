import { getClient } from "@/db";
import { requireApiAdmin } from "@/app/admin-auth";
import { enforceRateLimit } from "@/app/rate-limit";
import {
  parsePositiveIntId,
  readRecruitmentJson,
  recruitmentErrorResponse,
} from "@/app/recruitment/http";
import { addInternalAdminNote } from "@/app/recruitment/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const admin = await requireApiAdmin(["super_admin", "admin"]);
  if (admin instanceof Response) return admin;

  const limited = enforceRateLimit(
    request,
    "admin-recruitment-notes",
    String(admin.id),
    100,
    60 * 1000,
  );
  if (limited) return limited;

  try {
    const { id } = await context.params;
    const applicationId = parsePositiveIntId(id);
    const body = await readRecruitmentJson(request);

    const note = await getClient().begin((tx) =>
      addInternalAdminNote(tx, applicationId, admin.id, body.note),
    );

    return Response.json(
      { ok: true, note },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return recruitmentErrorResponse(error);
  }
}
