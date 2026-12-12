import { getClient } from "@/db";
import { requireApiAdmin } from "@/app/admin-auth";
import { enforceRateLimit } from "@/app/rate-limit";
import {
  readRecruitmentJson,
  recruitmentErrorResponse,
} from "@/app/recruitment/http";
import {
  listAmbassadorLevels,
  updateAmbassadorLevel,
} from "@/app/recruitment/service";

export async function GET() {
  const admin = await requireApiAdmin(["super_admin", "admin"]);
  if (admin instanceof Response) return admin;

  try {
    const levels = await listAmbassadorLevels();
    return Response.json(
      { ok: true, levels },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return recruitmentErrorResponse(error);
  }
}

export async function PUT(request: Request) {
  const admin = await requireApiAdmin(["super_admin"]);
  if (admin instanceof Response) return admin;

  const limited = enforceRateLimit(
    request,
    "admin-recruitment-levels",
    String(admin.id),
    40,
    60 * 1000,
  );
  if (limited) return limited;

  try {
    const body = await readRecruitmentJson(request);
    await getClient().begin((tx) => updateAmbassadorLevel(tx, admin.id, body));
    const levels = await listAmbassadorLevels();
    return Response.json(
      { ok: true, levels },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return recruitmentErrorResponse(error);
  }
}
