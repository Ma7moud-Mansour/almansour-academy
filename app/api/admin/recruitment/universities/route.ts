import { getClient } from "@/db";
import { requireApiAdmin } from "@/app/admin-auth";
import { enforceRateLimit } from "@/app/rate-limit";
import {
  readRecruitmentJson,
  recruitmentErrorResponse,
} from "@/app/recruitment/http";
import {
  listUniversities,
  upsertUniversityDirectory,
} from "@/app/recruitment/service";

export async function GET() {
  const admin = await requireApiAdmin(["super_admin", "admin"]);
  if (admin instanceof Response) return admin;

  try {
    const universities = await listUniversities({ includeInactive: true });
    return Response.json(
      { ok: true, universities },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return recruitmentErrorResponse(error);
  }
}

export async function POST(request: Request) {
  const admin = await requireApiAdmin(["super_admin", "admin"]);
  if (admin instanceof Response) return admin;

  const limited = enforceRateLimit(
    request,
    "admin-recruitment-universities",
    String(admin.id),
    60,
    60 * 1000,
  );
  if (limited) return limited;

  try {
    const body = await readRecruitmentJson(request);
    const university = await getClient().begin((tx) =>
      upsertUniversityDirectory(tx, admin.id, body),
    );
    return Response.json(
      { ok: true, university },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return recruitmentErrorResponse(error);
  }
}
