import Link from "next/link";
import { platformManagers, requireControlAdmin } from "../../../control-access";
import ControlPageHeader from "../../../page-header";
import {
  getPublicProgramSettings,
  getRecruitmentOverview,
  listAmbassadorLevels,
  listApplications,
  listUniversities,
  type ApplicationListFilters,
} from "@/app/recruitment/service";
import "@/app/recruitment/recruitment.css";
import "@/app/campus/campus.css";
import RecruitmentAdminPanel from "./recruitment-admin-panel";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export const dynamic = "force-dynamic";

export default async function ControlRecruitmentApplicationsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const admin = await requireControlAdmin(platformManagers);
  const query = await searchParams;
  const pick = (k: string) => (typeof query[k] === "string" ? query[k] : "");

  const activeTab = ["applications", "universities", "levels", "settings"].includes(
    pick("tab"),
  )
    ? pick("tab")
    : "applications";

  const hasExpRaw = pick("hasExperience");
  const sortByRaw = pick("sortBy") || "submitted_at";
  const allowedSorts = [
    "submitted_at",
    "total_score",
    "full_name",
    "university_name",
    "status",
  ] as const;
  const sortBy = allowedSorts.includes(sortByRaw as (typeof allowedSorts)[number])
    ? (sortByRaw as ApplicationListFilters["sortBy"])
    : "submitted_at";

  const filters = {
    search: pick("search"),
    university: pick("university"),
    academicYear: pick("academicYear"),
    hasExperience:
      hasExpRaw === "yes" || hasExpRaw === "no" ? hasExpRaw : "",
    status: pick("status"),
    dateFrom: pick("dateFrom"),
    dateTo: pick("dateTo"),
    sortBy: sortBy ?? "submitted_at",
    sortDir: pick("sortDir") === "asc" ? "asc" : "desc",
  };

  const [overview, list, universities, settings, levels] = await Promise.all([
    getRecruitmentOverview(),
    listApplications({
      ...filters,
      hasExperience: filters.hasExperience as "yes" | "no" | "",
      sortBy,
      sortDir: filters.sortDir as "asc" | "desc",
      page: Number(pick("page") || 1),
      pageSize: 25,
    }),
    listUniversities({ includeInactive: true }),
    getPublicProgramSettings(),
    listAmbassadorLevels(),
  ]);

  return (
    <div className="campus-admin">
      <ControlPageHeader
        eyebrow="توظيف السفراء الجامعيين"
        title="طلبات توظيف السفراء"
        description="مراجعة طلبات السفراء الجدد، التقييم اليدوي بـ 100 درجة، إدارة مراحل القبول، وتفعيل حسابات المقبولين."
        actions={
          <Link className="control-secondary-action" href="/control/ambassadors">
            العمليات المالية والأكواد
          </Link>
        }
      />

      <RecruitmentAdminPanel
        isSuperAdmin={admin.role === "super_admin"}
        activeTab={activeTab}
        overview={overview}
        items={list.items.map((item) => ({
          ...item,
          submittedAt:
            item.submittedAt instanceof Date
              ? item.submittedAt.toISOString()
              : String(item.submittedAt),
        }))}
        pagination={list.pagination}
        filters={filters}
        universities={universities}
        settings={settings}
        levels={levels}
      />
    </div>
  );
}
