"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ConfirmDialog from "@/app/confirm-dialog";
import {
  ACADEMIC_YEARS,
  APPLICATION_STATUSES,
  CLASSIFICATION_LABELS,
  STATUS_LABELS,
  UNIVERSITY_CATEGORIES,
  labelForAcademicYear,
  labelForReach,
  type ApplicationStatus,
} from "@/app/recruitment/constants";
import type {
  PublicProgramSettings,
  UniversityDirectoryItem,
} from "@/app/recruitment/service";

type OverviewData = {
  counts: {
    total: number;
    submitted: number;
    underReview: number;
    shortlisted: number;
    infoRequired: number;
    interviewRequired: number;
    accepted: number;
    rejected: number;
    withdrawn: number;
    archived: number;
    acceptanceRate: number;
  };
  byUniversity: { universityName: string; total: number }[];
  byAcademicYear: { academicYear: string; total: number }[];
  overTime: { day: string; total: number }[];
};

type ApplicationListItem = {
  id: number;
  referenceCode: string;
  fullName: string;
  email: string;
  whatsapp: string;
  universityName: string;
  faculty: string;
  academicYear: string;
  estimatedReach: string;
  hasExperience: boolean;
  weeklyAvailability: string;
  status: ApplicationStatus;
  submittedAt: string;
  totalScore: number;
  manualReviewCompleted: boolean;
  classification: string;
};

type AmbassadorLevelItem = {
  id: number;
  slug: string;
  nameAr: string;
  nameEn: string;
  rankOrder: number;
  defaultCommissionBps: number | null;
  defaultDiscountBps: number | null;
  requirements: Record<string, unknown>;
  rewards: string[];
  responsibilities: string[];
  permissions: string[];
  requiresSuperAdminApproval: boolean;
  active: boolean;
};

export default function RecruitmentAdminPanel({
  isSuperAdmin,
  activeTab,
  overview,
  items,
  pagination,
  filters,
  universities,
  settings,
  levels,
}: {
  isSuperAdmin: boolean;
  activeTab: string;
  overview: OverviewData;
  items: ApplicationListItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  filters: {
    search: string;
    university: string;
    academicYear: string;
    hasExperience: string;
    status: string;
    dateFrom: string;
    dateTo: string;
    sortBy: string;
    sortDir: string;
  };
  universities: UniversityDirectoryItem[];
  settings: PublicProgramSettings;
  levels: AmbassadorLevelItem[];
}) {
  const router = useRouter();
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [busy, setBusy] = useState(false);

  // Settings form state
  const [settingsForm, setSettingsForm] = useState({
    applicationsOpen: settings.applicationsOpen,
    responseTimeAr: settings.responseTimeAr ?? "",
    responseTimeEn: settings.responseTimeEn ?? "",
    showCommissionRatesPublic: settings.showCommissionRatesPublic,
    showCertificatesPublic: settings.showCertificatesPublic,
    showRewardsPublic: settings.showRewardsPublic,
    faqCommissionsAr: settings.faqCommissionsAr ?? "",
    faqCommissionsEn: settings.faqCommissionsEn ?? "",
    faqPayoutsAr: settings.faqPayoutsAr ?? "",
    faqPayoutsEn: settings.faqPayoutsEn ?? "",
    dataRetentionDays: String(settings.dataRetentionDays),
  });
  const [purgeConfirmOpen, setPurgeConfirmOpen] = useState(false);

  const [schoolSearch, setSchoolSearch] = useState(""),
    [schoolPage, setSchoolPage] = useState(1),
    [editingSchool, setEditingSchool] = useState(false);
  const matches = universities.filter((u) =>
    [u.name, u.nameEn, u.governorate]
      .join(" ")
      .toLowerCase()
      .includes(schoolSearch.trim().toLowerCase()),
  );
  const pages = Math.max(1, Math.ceil(matches.length / 10)),
    current = Math.min(pages, schoolPage);
  function openSchool(u?: UniversityDirectoryItem) {
    setEditingSchool(!!u);
    setUniForm({
      name: u?.name ?? "",
      nameEn: u?.nameEn ?? "",
      category: u?.category ?? "public",
      governorate: u?.governorate ?? "",
      faculties: u?.faculties.join("، ") ?? "",
      active: u?.active ?? true,
    });
    requestAnimationFrame(() => document.getElementById("u-name")?.focus());
  }

  const [uniForm, setUniForm] = useState({
    name: "",
    nameEn: "",
    category: "public",
    governorate: "",
    faculties: "",
    active: true,
  });

  // Level editing state
  const [levelEdits, setLevelEdits] = useState<
    Record<
      number,
      {
        nameAr: string;
        nameEn: string;
        defaultCommissionPercent: string;
        defaultDiscountPercent: string;
        rewards: string;
        responsibilities: string;
        permissions: string;
        requiresSuperAdminApproval: boolean;
        active: boolean;
      }
    >
  >(() =>
    Object.fromEntries(
      levels.map((lvl) => [
        lvl.id,
        {
          nameAr: lvl.nameAr,
          nameEn: lvl.nameEn,
          defaultCommissionPercent:
            lvl.defaultCommissionBps != null
              ? String(lvl.defaultCommissionBps / 100)
              : "",
          defaultDiscountPercent:
            lvl.defaultDiscountBps != null
              ? String(lvl.defaultDiscountBps / 100)
              : "",
          rewards: lvl.rewards.join("\n"),
          responsibilities: lvl.responsibilities.join("\n"),
          permissions: lvl.permissions.join("\n"),
          requiresSuperAdminApproval: lvl.requiresSuperAdminApproval,
          active: lvl.active,
        },
      ]),
    ),
  );

  function buildQueryUrl(overrides: Record<string, string | number>) {
    const params = new URLSearchParams();
    const merged: Record<string, string> = {
      tab: activeTab,
      search: filters.search,
      university: filters.university,
      academicYear: filters.academicYear,
      hasExperience: filters.hasExperience,
      status: filters.status,
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo,
      sortBy: filters.sortBy,
      sortDir: filters.sortDir,
      page: String(pagination.page),
    };
    for (const [k, v] of Object.entries(overrides)) {
      merged[k] = String(v);
    }
    for (const [k, v] of Object.entries(merged)) {
      if (v) params.set(k, v);
    }
    return `/control/ambassadors/applications?${params.toString()}`;
  }

  const exportQuery = new URLSearchParams();
  if (filters.search) exportQuery.set("search", filters.search);
  if (filters.university) exportQuery.set("university", filters.university);
  if (filters.academicYear)
    exportQuery.set("academicYear", filters.academicYear);
  if (filters.hasExperience)
    exportQuery.set("hasExperience", filters.hasExperience);
  if (filters.status) exportQuery.set("status", filters.status);
  if (filters.dateFrom) exportQuery.set("dateFrom", filters.dateFrom);
  if (filters.dateTo) exportQuery.set("dateTo", filters.dateTo);
  const exportHref = `/api/admin/recruitment/export?${exportQuery.toString()}`;

  async function saveSettings(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const res = await fetch("/api/admin/recruitment/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...settingsForm,
          dataRetentionDays: Number(settingsForm.dataRetentionDays),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setErrorMessage(json.error || "تعذر حفظ إعدادات البرنامج.");
        return;
      }
      setStatusMessage("تم حفظ إعدادات برنامج التوظيف بنجاح.");
      router.refresh();
    } catch {
      setErrorMessage("حدث خطأ أثناء الحفظ.");
    } finally {
      setBusy(false);
    }
  }

  async function executePurge() {
    setPurgeConfirmOpen(false);
    setBusy(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const res = await fetch("/api/admin/recruitment/settings", {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setErrorMessage(json.error || "تعذر تنفيذ التنظيف.");
        return;
      }
      setStatusMessage(
        `تم حذف ${json.deletedCount} طلبًا منتهي الصلاحية وفق سياسة الاحتفاظ بالبيانات.`,
      );
      router.refresh();
    } catch {
      setErrorMessage("حدث خطأ أثناء تنظيف البيانات.");
    } finally {
      setBusy(false);
    }
  }

  async function saveUniversity(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const res = await fetch("/api/admin/recruitment/universities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(uniForm),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setErrorMessage(json.error || "تعذر حفظ بيانات الجامعة.");
        return;
      }
      setStatusMessage("تم حفظ الجامعة والكليات بنجاح.");
      setEditingSchool(false);
      setUniForm({
        name: "",
        nameEn: "",
        category: "public",
        governorate: "",
        faculties: "",
        active: true,
      });
      router.refresh();
    } catch {
      setErrorMessage("حدث خطأ أثناء حفظ الجامعة.");
    } finally {
      setBusy(false);
    }
  }

  async function saveLevel(levelId: number) {
    const data = levelEdits[levelId];
    if (!data) return;
    setBusy(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const res = await fetch("/api/admin/recruitment/levels", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: levelId, ...data }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setErrorMessage(json.error || "تعذر تحديث المستوى.");
        return;
      }
      setStatusMessage("تم تحديث إعدادات مستوى السفير بنجاح.");
      router.refresh();
    } catch {
      setErrorMessage("حدث خطأ أثناء التحديث.");
    } finally {
      setBusy(false);
    }
  }

  const maxOverTime = Math.max(
    1,
    ...overview.overTime.map((point) => point.total),
  );

  return (
    <div className="recruit-admin">
      {/* Sub-navigation Tabs */}
      <nav className="campus-tabs" aria-label="أقسام توظيف السفراء">
        <Link
          href="/control/ambassadors/applications?tab=applications"
          aria-current={activeTab === "applications" ? "page" : undefined}
        >
          الطلبات والإحصاءات ({overview.counts.total})
        </Link>
        <Link
          href="/control/ambassadors/applications?tab=universities"
          aria-current={activeTab === "universities" ? "page" : undefined}
        >
          الجامعات والكليات ({universities.length})
        </Link>
        <Link
          href="/control/ambassadors/applications?tab=levels"
          aria-current={activeTab === "levels" ? "page" : undefined}
        >
          مستويات السفراء ({levels.length})
        </Link>
        <Link
          href="/control/ambassadors/applications?tab=settings"
          aria-current={activeTab === "settings" ? "page" : undefined}
        >
          إعدادات البرنامج والخصوصية
        </Link>
        <Link href="/control/ambassadors">← العمليات المالية والأكواد</Link>
      </nav>

      {statusMessage && (
        <div className="recruit-alert is-success" role="status">
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div className="recruit-alert is-error" role="alert">
          {errorMessage}
        </div>
      )}

      {/* TAB 1: Overview & Applications */}
      {activeTab === "applications" && (
        <>
          <div className="recruit-kpi-grid">
            <div className="recruit-kpi">
              <small>إجمالي الطلبات</small>
              <strong>{overview.counts.total}</strong>
            </div>
            <div className="recruit-kpi">
              <small>طلبات جديدة (معلّقة)</small>
              <strong>{overview.counts.submitted}</strong>
            </div>
            <div className="recruit-kpi">
              <small>قيد المراجعة</small>
              <strong>{overview.counts.underReview}</strong>
            </div>
            <div className="recruit-kpi">
              <small>القائمة المختصرة</small>
              <strong>{overview.counts.shortlisted}</strong>
            </div>
            <div className="recruit-kpi">
              <small>المقبولون</small>
              <strong>{overview.counts.accepted}</strong>
            </div>
            <div className="recruit-kpi">
              <small>المرفوضون</small>
              <strong>{overview.counts.rejected}</strong>
            </div>
            <div className="recruit-kpi">
              <small>نسبة القبول</small>
              <strong>{overview.counts.acceptanceRate}%</strong>
            </div>
          </div>

          {/* Analytics Breakdown */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              gap: 16,
            }}
          >
            <section className="recruit-admin-panel">
              <h3>الطلبات حسب الجامعة (الأعلى)</h3>
              {overview.byUniversity.length ? (
                <ul
                  style={{
                    listStyle: "none",
                    padding: 0,
                    margin: 0,
                    display: "grid",
                    gap: 8,
                  }}
                >
                  {overview.byUniversity.slice(0, 8).map((u) => (
                    <li
                      key={u.universityName}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: 14,
                        borderBottom: "1px solid #f0f3f7",
                        paddingBottom: 6,
                      }}
                    >
                      <span>{u.universityName}</span>
                      <strong>{u.total}</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <p style={{ color: "var(--ink-soft)", fontSize: 14 }}>
                  لا توجد بيانات بعد.
                </p>
              )}
            </section>

            <section className="recruit-admin-panel">
              <h3>الطلبات حسب السنة الدراسية</h3>
              {overview.byAcademicYear.length ? (
                <ul
                  style={{
                    listStyle: "none",
                    padding: 0,
                    margin: 0,
                    display: "grid",
                    gap: 8,
                  }}
                >
                  {overview.byAcademicYear.map((yr) => (
                    <li
                      key={yr.academicYear}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: 14,
                        borderBottom: "1px solid #f0f3f7",
                        paddingBottom: 6,
                      }}
                    >
                      <span>{labelForAcademicYear(yr.academicYear, "ar")}</span>
                      <strong>{yr.total}</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <p style={{ color: "var(--ink-soft)", fontSize: 14 }}>
                  لا توجد بيانات بعد.
                </p>
              )}
            </section>

            <section className="recruit-admin-panel">
              <h3>الطلبات خلال آخر 30 يومًا</h3>
              {overview.overTime.length ? (
                <>
                  <div
                    className="recruit-chart-bars"
                    aria-label="تطور الطلبات اليومي"
                  >
                    {overview.overTime.map((pt) => (
                      <div
                        key={pt.day}
                        className="recruit-chart-bar"
                        title={`${pt.day}: ${pt.total}`}
                        style={{
                          height: `${Math.max(10, Math.round((pt.total / maxOverTime) * 100))}%`,
                        }}
                      />
                    ))}
                  </div>
                  <small style={{ color: "var(--ink-soft)" }}>
                    {overview.overTime[0]?.day} —{" "}
                    {overview.overTime.at(-1)?.day}
                  </small>
                </>
              ) : (
                <p style={{ color: "var(--ink-soft)", fontSize: 14 }}>
                  لا توجد طلبات خلال آخر 30 يومًا.
                </p>
              )}
            </section>
          </div>

          {/* Filters & Export */}
          <section className="recruit-admin-panel">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 12,
                marginBottom: 14,
              }}
            >
              <h2 style={{ margin: 0 }}>جدول طلبات التقديم</h2>
              <a className="recruit-btn-outline" href={exportHref}>
                تصدير CSV (Excel)
              </a>
            </div>

            <form
              method="get"
              action="/control/ambassadors/applications"
              className="recruit-filters-grid"
              style={{ marginBottom: 18 }}
            >
              <input type="hidden" name="tab" value="applications" />
              <div className="recruit-field">
                <label className="recruit-label" htmlFor="f-search">
                  بحث
                </label>
                <input
                  id="f-search"
                  name="search"
                  className="recruit-input"
                  defaultValue={filters.search}
                  placeholder="الاسم، البريد، المرجع، الجامعة..."
                />
              </div>

              <div className="recruit-field">
                <label className="recruit-label" htmlFor="f-status">
                  الحالة
                </label>
                <select
                  id="f-status"
                  name="status"
                  className="recruit-select"
                  defaultValue={filters.status}
                >
                  <option value="">كل الحالات</option>
                  {APPLICATION_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {STATUS_LABELS[st].ar}
                    </option>
                  ))}
                </select>
              </div>

              <div className="recruit-field">
                <label className="recruit-label" htmlFor="f-uni">
                  الجامعة
                </label>
                <select
                  id="f-uni"
                  name="university"
                  className="recruit-select"
                  defaultValue={filters.university}
                >
                  <option value="">كل الجامعات</option>
                  {universities.map((u) => (
                    <option key={u.id} value={u.name}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="recruit-field">
                <label className="recruit-label" htmlFor="f-year">
                  السنة الدراسية
                </label>
                <select
                  id="f-year"
                  name="academicYear"
                  className="recruit-select"
                  defaultValue={filters.academicYear}
                >
                  <option value="">الكل</option>
                  {ACADEMIC_YEARS.map((y) => (
                    <option key={y.value} value={y.value}>
                      {y.ar}
                    </option>
                  ))}
                </select>
              </div>

              <div className="recruit-field">
                <label className="recruit-label" htmlFor="f-exp">
                  خبرة تسويقية
                </label>
                <select
                  id="f-exp"
                  name="hasExperience"
                  className="recruit-select"
                  defaultValue={filters.hasExperience}
                >
                  <option value="">الكل</option>
                  <option value="yes">لديه خبرة</option>
                  <option value="no">بدون خبرة سابقة</option>
                </select>
              </div>

              <div className="recruit-field">
                <label className="recruit-label" htmlFor="f-from">
                  من تاريخ
                </label>
                <input
                  id="f-from"
                  type="date"
                  name="dateFrom"
                  className="recruit-input"
                  defaultValue={filters.dateFrom}
                />
              </div>

              <div className="recruit-field">
                <label className="recruit-label" htmlFor="f-to">
                  إلى تاريخ
                </label>
                <input
                  id="f-to"
                  type="date"
                  name="dateTo"
                  className="recruit-input"
                  defaultValue={filters.dateTo}
                />
              </div>

              <div className="recruit-field">
                <label className="recruit-label" htmlFor="f-sort">
                  الترتيب
                </label>
                <select
                  id="f-sort"
                  name="sortBy"
                  className="recruit-select"
                  defaultValue={filters.sortBy}
                >
                  <option value="submitted_at">تاريخ التقديم</option>
                  <option value="total_score">درجة التقييم</option>
                  <option value="full_name">اسم المتقدم</option>
                  <option value="university_name">الجامعة</option>
                  <option value="status">الحالة</option>
                </select>
              </div>

              <div className="recruit-field">
                <label className="recruit-label" htmlFor="f-dir">
                  الاتجاه
                </label>
                <select
                  id="f-dir"
                  name="sortDir"
                  className="recruit-select"
                  defaultValue={filters.sortDir}
                >
                  <option value="desc">تنازلي</option>
                  <option value="asc">تصاعدي</option>
                </select>
              </div>

              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="submit"
                  className="recruit-btn"
                  style={{ minHeight: 42 }}
                >
                  تطبيق الفلاتر
                </button>
                <Link
                  href="/control/ambassadors/applications?tab=applications"
                  className="recruit-btn-outline"
                  style={{ minHeight: 42 }}
                >
                  إعادة ضبط
                </Link>
              </div>
            </form>

            {!items.length ? (
              <p role="status">لا توجد طلبات مطابقة للبحث الحالي.</p>
            ) : (
              <div className="recruit-admin-table-wrap">
                <table className="recruit-admin-table">
                  <thead>
                    <tr>
                      <th>المتقدم والمرجع</th>
                      <th>الجامعة</th>
                      <th>الكلية</th>
                      <th>السنة</th>
                      <th>الوصول التقريبي</th>
                      <th>خبرة</th>
                      <th>التقييم</th>
                      <th>الحالة</th>
                      <th>تاريخ التقديم</th>
                      <th>إجراء</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => {
                      const statusMeta = STATUS_LABELS[item.status];
                      const classMeta =
                        CLASSIFICATION_LABELS[item.classification] ??
                        CLASSIFICATION_LABELS.PENDING_REVIEW;
                      return (
                        <tr key={item.id}>
                          <td>
                            <strong style={{ display: "block" }}>
                              {item.fullName}
                            </strong>
                            <small
                              dir="ltr"
                              style={{ color: "var(--ink-soft)" }}
                            >
                              {item.referenceCode}
                            </small>
                          </td>
                          <td>{item.universityName}</td>
                          <td>{item.faculty}</td>
                          <td>
                            {labelForAcademicYear(item.academicYear, "ar")}
                          </td>
                          <td>{labelForReach(item.estimatedReach, "ar")}</td>
                          <td>{item.hasExperience ? "نعم" : "لا"}</td>
                          <td>
                            <strong style={{ display: "block" }}>
                              {item.totalScore} / 100
                            </strong>
                            <span
                              className={`recruit-badge tone-${classMeta.tone}`}
                            >
                              {classMeta.ar}
                            </span>
                          </td>
                          <td>
                            <span
                              className={`recruit-badge tone-${statusMeta.tone}`}
                            >
                              {statusMeta.ar}
                            </span>
                          </td>
                          <td>
                            {new Date(item.submittedAt).toLocaleDateString(
                              "ar-EG",
                              {
                                timeZone: "Africa/Cairo",
                              },
                            )}
                          </td>
                          <td>
                            <Link
                              href={`/control/ambassadors/applications/${item.id}`}
                              className="recruit-btn-subtle"
                            >
                              مراجعة وتقييم
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            {pagination.totalPages > 1 && (
              <nav className="campus-pager" aria-label="التنقل بين الصفحات">
                {pagination.page > 1 && (
                  <Link href={buildQueryUrl({ page: pagination.page - 1 })}>
                    السابق
                  </Link>
                )}
                <span style={{ fontSize: 13, fontWeight: 700 }}>
                  صفحة {pagination.page} من {pagination.totalPages} (
                  {pagination.total} طلب)
                </span>
                {pagination.page < pagination.totalPages && (
                  <Link href={buildQueryUrl({ page: pagination.page + 1 })}>
                    التالي
                  </Link>
                )}
              </nav>
            )}
          </section>
        </>
      )}

      {/* TAB 2: Universities Directory */}
      {activeTab === "universities" && (
        <div className="recruit-admin-split">
          <section className="recruit-admin-panel">
            <h2 id="directory">
              دليل الجامعات والمعاهد المصرية ({universities.length})
            </h2>
            <div className="queue-tools">
              <button className="recruit-btn" onClick={() => openSchool()}>
                إضافة جامعة
              </button>
              <label>
                بحث بالجامعة أو المحافظة{" "}
                <input
                  type="search"
                  value={schoolSearch}
                  onChange={(e) => {
                    setSchoolPage(1);
                    setSchoolSearch(e.target.value);
                  }}
                />
              </label>
            </div>
            {!matches.length && <p role="status">لا توجد جامعات مطابقة.</p>}
            <div className="recruit-admin-table-wrap">
              <table className="recruit-admin-table">
                <thead>
                  <tr>
                    <th>الجامعة / المعهد</th>
                    <th>الفئة</th>
                    <th>المحافظة</th>
                    <th>الكليات</th>
                    <th>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {matches.slice((current - 1) * 10, current * 10).map((u) => (
                    <tr key={u.id}>
                      <td>
                        <strong>{u.name}</strong>
                        <button
                          type="button"
                          className="recruit-btn-subtle"
                          aria-label={"تعديل " + u.name}
                          onClick={() => openSchool(u)}
                        >
                          تعديل
                        </button>
                        {u.nameEn && (
                          <small
                            style={{
                              display: "block",
                              color: "var(--ink-soft)",
                            }}
                          >
                            {u.nameEn}
                          </small>
                        )}
                      </td>
                      <td>
                        {UNIVERSITY_CATEGORIES.find(
                          (c) => c.value === u.category,
                        )?.ar ?? u.category}
                      </td>
                      <td>{u.governorate || "—"}</td>
                      <td style={{ maxWidth: 320, fontSize: 13 }}>
                        <details>
                          <summary>{u.faculties.length} كلية</summary>
                          {u.faculties.join("، ")}
                        </details>
                      </td>
                      <td>
                        <span
                          className={`recruit-badge ${u.active ? "tone-success" : "tone-neutral"}`}
                        >
                          {u.active ? "نشطة" : "معطّلة"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <nav aria-label="صفحات الجامعات" className="queue-tools">
              <button
                disabled={current === 1}
                onClick={() => setSchoolPage(current - 1)}
              >
                السابق
              </button>
              {current} / {pages}
              <button
                disabled={current === pages}
                onClick={() => setSchoolPage(current + 1)}
              >
                التالي
              </button>
            </nav>
          </section>
          <section className="recruit-admin-panel">
            <h2>{editingSchool ? "تعديل " + uniForm.name : "إضافة جامعة"}</h2>
            <a href="#directory">العودة للقائمة</a>
            <form
              onSubmit={saveUniversity}
              style={{ display: "grid", gap: 12 }}
            >
              <div className="recruit-field">
                <label className="recruit-label" htmlFor="u-name">
                  اسم الجامعة بالعربية *
                </label>
                <input
                  id="u-name"
                  readOnly={editingSchool}
                  style={{ scrollMarginTop: 150 }}
                  required
                  className="recruit-input"
                  value={uniForm.name}
                  onChange={(e) =>
                    setUniForm((p) => ({ ...p, name: e.target.value }))
                  }
                />
              </div>
              <div className="recruit-field">
                <label className="recruit-label" htmlFor="u-name-en">
                  اسم الجامعة بالإنجليزية
                </label>
                <input
                  id="u-name-en"
                  dir="ltr"
                  className="recruit-input"
                  value={uniForm.nameEn}
                  onChange={(e) =>
                    setUniForm((p) => ({ ...p, nameEn: e.target.value }))
                  }
                />
              </div>
              <div className="recruit-field">
                <label className="recruit-label" htmlFor="u-cat">
                  التصنيف *
                </label>
                <select
                  id="u-cat"
                  className="recruit-select"
                  value={uniForm.category}
                  onChange={(e) =>
                    setUniForm((p) => ({ ...p, category: e.target.value }))
                  }
                >
                  {UNIVERSITY_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.ar}
                    </option>
                  ))}
                </select>
              </div>
              <div className="recruit-field">
                <label className="recruit-label" htmlFor="u-gov">
                  المحافظة
                </label>
                <input
                  id="u-gov"
                  className="recruit-input"
                  value={uniForm.governorate}
                  onChange={(e) =>
                    setUniForm((p) => ({ ...p, governorate: e.target.value }))
                  }
                />
              </div>
              <div className="recruit-field">
                <label className="recruit-label" htmlFor="u-fac">
                  الكليات (مفصولة بفاصلة) *
                </label>
                <textarea
                  id="u-fac"
                  required
                  className="recruit-textarea"
                  value={uniForm.faculties}
                  placeholder="الحاسبات والمعلومات، الهندسة، التجارة..."
                  onChange={(e) =>
                    setUniForm((p) => ({ ...p, faculties: e.target.value }))
                  }
                />
              </div>
              <label className="recruit-agreement-item">
                <input
                  type="checkbox"
                  checked={uniForm.active}
                  onChange={(e) =>
                    setUniForm((p) => ({ ...p, active: e.target.checked }))
                  }
                />
                <span>ظاهرة في استمارة التقديم</span>
              </label>
              <button type="submit" className="recruit-btn" disabled={busy}>
                حفظ الجامعة
              </button>
            </form>
          </section>
        </div>
      )}

      {/* TAB 3: Ambassador Progression Levels */}
      {activeTab === "levels" && (
        <section className="recruit-admin-panel">
          <h2>مستويات التدرّج للسفراء (قابلة للتخصيص من مدير المنصة)</h2>
          <p
            style={{
              color: "var(--ink-muted)",
              fontSize: 14,
              marginBottom: 18,
            }}
          >
            لا توجد حدود ترقية ثابتة داخل الكود. جميع الترقيات تتطلب موافقة مدير
            المنصة (Super Admin).
          </p>
          <div style={{ display: "grid", gap: 18 }}>
            {levels.map((lvl) => {
              const draft = levelEdits[lvl.id];
              if (!draft) return null;
              return (
                <details key={lvl.id} className="recruit-review-block">
                  <summary className="recruit-review-head">
                    <h3>
                      #{lvl.rankOrder} · {lvl.nameAr} ({lvl.nameEn})
                    </h3>
                    <span className="recruit-badge tone-info">{lvl.slug}</span>
                  </summary>
                  <div className="recruit-field-grid">
                    <label className="recruit-field">
                      <span className="recruit-label">الاسم بالعربية</span>
                      <input
                        className="recruit-input"
                        disabled={!isSuperAdmin}
                        value={draft.nameAr}
                        onChange={(e) =>
                          setLevelEdits((p) => ({
                            ...p,
                            [lvl.id]: { ...p[lvl.id], nameAr: e.target.value },
                          }))
                        }
                      />
                    </label>
                    <label className="recruit-field">
                      <span className="recruit-label">الاسم بالإنجليزية</span>
                      <input
                        dir="ltr"
                        className="recruit-input"
                        disabled={!isSuperAdmin}
                        value={draft.nameEn}
                        onChange={(e) =>
                          setLevelEdits((p) => ({
                            ...p,
                            [lvl.id]: { ...p[lvl.id], nameEn: e.target.value },
                          }))
                        }
                      />
                    </label>
                    <label className="recruit-field">
                      <span className="recruit-label">
                        نسبة العمولة الافتراضية % (اتركه فارغًا لاتباع شرائح
                        الفصل)
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        max={100}
                        className="recruit-input"
                        disabled={!isSuperAdmin}
                        value={draft.defaultCommissionPercent}
                        onChange={(e) =>
                          setLevelEdits((p) => ({
                            ...p,
                            [lvl.id]: {
                              ...p[lvl.id],
                              defaultCommissionPercent: e.target.value,
                            },
                          }))
                        }
                      />
                    </label>
                    <label className="recruit-field">
                      <span className="recruit-label">
                        خصم الكود الافتراضي % (اختياري)
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        max={100}
                        className="recruit-input"
                        disabled={!isSuperAdmin}
                        value={draft.defaultDiscountPercent}
                        onChange={(e) =>
                          setLevelEdits((p) => ({
                            ...p,
                            [lvl.id]: {
                              ...p[lvl.id],
                              defaultDiscountPercent: e.target.value,
                            },
                          }))
                        }
                      />
                    </label>
                    <label className="recruit-field">
                      <span className="recruit-label">
                        المسؤوليات (سطر لكل بند)
                      </span>
                      <textarea
                        className="recruit-textarea"
                        disabled={!isSuperAdmin}
                        value={draft.responsibilities}
                        onChange={(e) =>
                          setLevelEdits((p) => ({
                            ...p,
                            [lvl.id]: {
                              ...p[lvl.id],
                              responsibilities: e.target.value,
                            },
                          }))
                        }
                      />
                    </label>
                    <label className="recruit-field">
                      <span className="recruit-label">
                        المكافآت المعتمدة (سطر لكل بند)
                      </span>
                      <textarea
                        className="recruit-textarea"
                        disabled={!isSuperAdmin}
                        value={draft.rewards}
                        onChange={(e) =>
                          setLevelEdits((p) => ({
                            ...p,
                            [lvl.id]: { ...p[lvl.id], rewards: e.target.value },
                          }))
                        }
                      />
                    </label>
                  </div>
                  {isSuperAdmin && (
                    <div style={{ marginTop: 12 }}>
                      <button
                        type="button"
                        className="recruit-btn"
                        disabled={busy}
                        onClick={() => void saveLevel(lvl.id)}
                      >
                        حفظ تعديلات المستوى
                      </button>
                    </div>
                  )}
                </details>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 4: Program Settings & Data Retention */}
      {activeTab === "settings" && (
        <section className="recruit-admin-panel">
          <h2>
            إعدادات بوابة التوظيف والأسئلة المالية وسياسة الاحتفاظ بالبيانات
          </h2>
          {!isSuperAdmin && (
            <div className="recruit-alert is-info">
              تعديل إعدادات البرنامج وسياسة الاحتفاظ بالبيانات متاح لمدير المنصة
              (Super Admin) فقط.
            </div>
          )}
          <form
            onSubmit={saveSettings}
            style={{ display: "grid", gap: 16, maxWidth: 820 }}
          >
            <label className="recruit-agreement-item">
              <input
                type="checkbox"
                disabled={!isSuperAdmin}
                checked={settingsForm.applicationsOpen}
                onChange={(e) =>
                  setSettingsForm((p) => ({
                    ...p,
                    applicationsOpen: e.target.checked,
                  }))
                }
              />
              <span>فتح استقبال طلبات التقديم الجديدة على البوابة</span>
            </label>

            <div className="recruit-field-grid">
              <label className="recruit-agreement-item">
                <input
                  type="checkbox"
                  disabled={!isSuperAdmin}
                  checked={settingsForm.showCommissionRatesPublic}
                  onChange={(e) =>
                    setSettingsForm((p) => ({
                      ...p,
                      showCommissionRatesPublic: e.target.checked,
                    }))
                  }
                />
                <span>إظهار نسب العمولات المعتمدة علنًا</span>
              </label>
              <label className="recruit-agreement-item">
                <input
                  type="checkbox"
                  disabled={!isSuperAdmin}
                  checked={settingsForm.showCertificatesPublic}
                  onChange={(e) =>
                    setSettingsForm((p) => ({
                      ...p,
                      showCertificatesPublic: e.target.checked,
                    }))
                  }
                />
                <span>تفعيل ذكر الشهادات في المزايا العامة</span>
              </label>
              <label className="recruit-agreement-item">
                <input
                  type="checkbox"
                  disabled={!isSuperAdmin}
                  checked={settingsForm.showRewardsPublic}
                  onChange={(e) =>
                    setSettingsForm((p) => ({
                      ...p,
                      showRewardsPublic: e.target.checked,
                    }))
                  }
                />
                <span>تفعيل ذكر المكافآت في المزايا العامة</span>
              </label>
            </div>

            <div className="recruit-field-grid">
              <label className="recruit-field">
                <span className="recruit-label">
                  رسالة مدة الرد المتوقعة (عربي — اختياري)
                </span>
                <input
                  className="recruit-input"
                  disabled={!isSuperAdmin}
                  value={settingsForm.responseTimeAr}
                  placeholder="اتركه فارغًا لعدم الالتزام بمدة محددة"
                  onChange={(e) =>
                    setSettingsForm((p) => ({
                      ...p,
                      responseTimeAr: e.target.value,
                    }))
                  }
                />
              </label>
              <label className="recruit-field">
                <span className="recruit-label">
                  Expected Response Time Note (English — Optional)
                </span>
                <input
                  dir="ltr"
                  className="recruit-input"
                  disabled={!isSuperAdmin}
                  value={settingsForm.responseTimeEn}
                  placeholder="Leave blank to avoid promising a fixed timeframe"
                  onChange={(e) =>
                    setSettingsForm((p) => ({
                      ...p,
                      responseTimeEn: e.target.value,
                    }))
                  }
                />
              </label>
            </div>

            <div className="recruit-field-grid">
              <label className="recruit-field">
                <span className="recruit-label">
                  إجابة سؤال «كيف تُحسب العمولات؟» (عربي)
                </span>
                <textarea
                  className="recruit-textarea"
                  disabled={!isSuperAdmin}
                  value={settingsForm.faqCommissionsAr}
                  onChange={(e) =>
                    setSettingsForm((p) => ({
                      ...p,
                      faqCommissionsAr: e.target.value,
                    }))
                  }
                />
              </label>
              <label className="recruit-field">
                <span className="recruit-label">
                  FAQ Answer: How are commissions calculated? (English)
                </span>
                <textarea
                  dir="ltr"
                  className="recruit-textarea"
                  disabled={!isSuperAdmin}
                  value={settingsForm.faqCommissionsEn}
                  onChange={(e) =>
                    setSettingsForm((p) => ({
                      ...p,
                      faqCommissionsEn: e.target.value,
                    }))
                  }
                />
              </label>
            </div>

            <div className="recruit-field-grid">
              <label className="recruit-field">
                <span className="recruit-label">
                  إجابة سؤال «كيف ومتى تُصرف العمولات؟» (عربي)
                </span>
                <textarea
                  className="recruit-textarea"
                  disabled={!isSuperAdmin}
                  value={settingsForm.faqPayoutsAr}
                  onChange={(e) =>
                    setSettingsForm((p) => ({
                      ...p,
                      faqPayoutsAr: e.target.value,
                    }))
                  }
                />
              </label>
              <label className="recruit-field">
                <span className="recruit-label">
                  FAQ Answer: How and when are commissions paid? (English)
                </span>
                <textarea
                  dir="ltr"
                  className="recruit-textarea"
                  disabled={!isSuperAdmin}
                  value={settingsForm.faqPayoutsEn}
                  onChange={(e) =>
                    setSettingsForm((p) => ({
                      ...p,
                      faqPayoutsEn: e.target.value,
                    }))
                  }
                />
              </label>
            </div>

            <label className="recruit-field" style={{ maxWidth: 260 }}>
              <span className="recruit-label">
                مدة الاحتفاظ بالبيانات بالأيام (30 – 3650)
              </span>
              <input
                type="number"
                min={30}
                max={3650}
                className="recruit-input"
                disabled={!isSuperAdmin}
                value={settingsForm.dataRetentionDays}
                onChange={(e) =>
                  setSettingsForm((p) => ({
                    ...p,
                    dataRetentionDays: e.target.value,
                  }))
                }
              />
            </label>

            {isSuperAdmin && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                <button type="submit" className="recruit-btn" disabled={busy}>
                  حفظ الإعدادات
                </button>
                <button
                  type="button"
                  className="recruit-btn-outline"
                  disabled={busy}
                  onClick={() => setPurgeConfirmOpen(true)}
                >
                  حذف الطلبات المنتهية (Retention Purge)
                </button>
              </div>
            )}
          </form>

          <ConfirmDialog
            open={purgeConfirmOpen}
            title="تأكيد حذف البيانات المنتهية"
            message="سيتم حذف جميع الطلبات المرفوضة والمنسحبة والمؤرشفة التي تجاوزت مدة الاحتفاظ بالبيانات نهائيًا. هل تريد المتابعة؟"
            confirmLabel="نعم، تنفيذ الحذف"
            busy={busy}
            onConfirm={executePurge}
            onCancel={() => setPurgeConfirmOpen(false)}
          />
        </section>
      )}
    </div>
  );
}
