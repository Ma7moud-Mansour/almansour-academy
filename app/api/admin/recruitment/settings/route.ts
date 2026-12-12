import { getClient } from "@/db";
import { requireApiAdmin } from "@/app/admin-auth";
import { enforceRateLimit } from "@/app/rate-limit";
import {
  readRecruitmentJson,
  recruitmentErrorResponse,
} from "@/app/recruitment/http";
import {
  getPublicProgramSettings,
  purgeExpiredApplications,
  updateProgramSettings,
} from "@/app/recruitment/service";

export async function GET() {
  const admin = await requireApiAdmin(["super_admin", "admin"]);
  if (admin instanceof Response) return admin;

  try {
    const settings = await getPublicProgramSettings();
    return Response.json(
      { ok: true, settings },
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
    "admin-recruitment-settings",
    String(admin.id),
    30,
    60 * 1000,
  );
  if (limited) return limited;

  try {
    const body = await readRecruitmentJson(request);
    await getClient().begin((tx) => updateProgramSettings(tx, admin.id, body));
    const settings = await getPublicProgramSettings();
    return Response.json(
      { ok: true, settings },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return recruitmentErrorResponse(error);
  }
}

export async function DELETE(request: Request) {
  const admin = await requireApiAdmin(["super_admin"]);
  if (admin instanceof Response) return admin;

  const limited = enforceRateLimit(
    request,
    "admin-recruitment-purge",
    String(admin.id),
    10,
    60 * 1000,
  );
  if (limited) return limited;

  try {
    const result = await getClient().begin((tx) =>
      purgeExpiredApplications(tx, admin.id),
    );
    return Response.json(
      { ok: true, ...result },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return recruitmentErrorResponse(error);
  }
}
