import { getClient } from "@/db";
import { requireApiAdmin } from "@/app/admin-auth";
import { enforceRateLimit } from "@/app/rate-limit";
import { recruitmentErrorResponse } from "@/app/recruitment/http";
import {
  exportApplicationsCsv,
  type ApplicationListFilters,
} from "@/app/recruitment/service";

export async function GET(request: Request) {
  const admin = await requireApiAdmin(["super_admin", "admin"]);
  if (admin instanceof Response) return admin;

  const limited = enforceRateLimit(
    request,
    "admin-recruitment-export",
    String(admin.id),
    20,
    60 * 1000,
  );
  if (limited) return limited;

  try {
    const { searchParams } = new URL(request.url);
    const hasExpRaw = searchParams.get("hasExperience") ?? "";
    const filters: ApplicationListFilters = {
      search: searchParams.get("search") ?? "",
      university: searchParams.get("university") ?? "",
      academicYear: searchParams.get("academicYear") ?? "",
      hasExperience:
        hasExpRaw === "yes" || hasExpRaw === "no" ? hasExpRaw : "",
      status: searchParams.get("status") ?? "",
      dateFrom: searchParams.get("dateFrom") ?? "",
      dateTo: searchParams.get("dateTo") ?? "",
    };

    const csv = await exportApplicationsCsv(filters);
    const db = getClient();
    await db`
      insert into audit_logs(admin_id, action, entity_type, entity_id, metadata)
      values (${admin.id}, 'recruitment_csv_export', 'ambassador_application', 'export', ${db.json(JSON.parse(JSON.stringify(filters)))}::jsonb)
    `;

    const filename = `elmansour-ambassador-applications-${new Date().toISOString().slice(0, 10)}.csv`;
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return recruitmentErrorResponse(error);
  }
}
