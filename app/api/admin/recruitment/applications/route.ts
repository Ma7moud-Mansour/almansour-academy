import { requireApiAdmin } from "@/app/admin-auth";
import { enforceRateLimit } from "@/app/rate-limit";
import { recruitmentErrorResponse } from "@/app/recruitment/http";
import {
  getRecruitmentOverview,
  listApplications,
  type ApplicationListFilters,
} from "@/app/recruitment/service";

export async function GET(request: Request) {
  const admin = await requireApiAdmin(["super_admin", "admin"]);
  if (admin instanceof Response) return admin;

  const limited = enforceRateLimit(
    request,
    "admin-recruitment-list",
    String(admin.id),
    120,
    60 * 1000,
  );
  if (limited) return limited;

  try {
    const { searchParams } = new URL(request.url);
    const hasExpRaw = searchParams.get("hasExperience") ?? "";
    const sortByRaw = searchParams.get("sortBy") ?? "submitted_at";
    const allowedSorts = [
      "submitted_at",
      "total_score",
      "full_name",
      "university_name",
      "status",
    ] as const;
    const sortBy = allowedSorts.includes(
      sortByRaw as (typeof allowedSorts)[number],
    )
      ? (sortByRaw as ApplicationListFilters["sortBy"])
      : "submitted_at";

    const filters: ApplicationListFilters = {
      search: searchParams.get("search") ?? "",
      university: searchParams.get("university") ?? "",
      academicYear: searchParams.get("academicYear") ?? "",
      hasExperience:
        hasExpRaw === "yes" || hasExpRaw === "no" ? hasExpRaw : "",
      status: searchParams.get("status") ?? "",
      dateFrom: searchParams.get("dateFrom") ?? "",
      dateTo: searchParams.get("dateTo") ?? "",
      sortBy,
      sortDir: searchParams.get("sortDir") === "asc" ? "asc" : "desc",
      page: Number(searchParams.get("page") ?? 1),
      pageSize: Number(searchParams.get("pageSize") ?? 25),
    };

    const includeOverview = searchParams.get("includeOverview") === "true";
    const [list, overview] = await Promise.all([
      listApplications(filters),
      includeOverview ? getRecruitmentOverview() : Promise.resolve(null),
    ]);

    return Response.json(
      { ok: true, ...list, ...(overview ? { overview } : {}) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return recruitmentErrorResponse(error);
  }
}
