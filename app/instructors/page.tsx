import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "../site-header";
import SiteFooter from "../site-footer";
import { getStudent } from "../student-session";
import { directory, filters, pageSize } from "./data";
import FieldSelect from "./field-select";
import { PersonCard } from "./person";
import s from "./people.module.css";

export const dynamic = "force-dynamic";
type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
export async function generateMetadata({
  searchParams,
}: Props): Promise<Metadata> {
  const q = await searchParams,
    en = q.lang === "en";
  const title = en ? "Meet Your Instructors" : "تعرّف على محاضري المنصور";
  const description = en
    ? "Explore teaching fields, instructor profiles and available courses at El Mansour Academy."
    : "تعرّف على خبرات محاضري المنصور وتخصصاتهم والكورسات المتاحة لكل محاضر.";
  return {
    title,
    description,
    openGraph: { title, description, url: "/instructors" },
    alternates: { canonical: "/instructors" },
    robots:
      q.q || q.field || q.page ? { index: false, follow: true } : undefined,
  };
}
export default async function Directory({ searchParams }: Props) {
  const raw = await searchParams,
    en = raw.lang === "en",
    t = (ar: string, english: string) => (en ? english : ar);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw))
    if (typeof value === "string") params.set(key, value);
  params.delete("featured");
  const input = filters(params),
    { q, field } = input;
  const [student, result] = await Promise.all([getStudent(), directory(input)]);
  const { items, total, available, page, fields } = result;
  const base = "/instructors" + (en ? "?lang=en" : "");
  function href(n: number, english = en) {
    const search = new URLSearchParams();
    if (english) search.set("lang", "en");
    if (q) search.set("q", q);
    if (field) search.set("field", field);
    if (n > 1) search.set("page", String(n));
    return "/instructors" + (search.size ? "?" + search : "");
  }
  const gridClass =
    items.length > 0 && items.length <= 2
      ? `${s.grid} ${s.gridCompact}`
      : s.grid;

  return (
    <main
      className={s.directory}
      lang={en ? "en" : "ar"}
      dir={en ? "ltr" : "rtl"}
    >
      <SiteHeader student={student} en={en} />

      <section className={s.directoryHero}>
        <div className={`container ${s.directoryHeroInner}`}>
          <div>
            <span className={s.heroKicker}>
              {t("وراء كل خطوة في رحلتك", "THE MINDS BEHIND YOUR SUCCESS")}
            </span>
            <h1>{t("تعرّف على محاضري المنصور", "Meet Your Instructors")}</h1>
            <p>
              {t(
                "نخبة من المحاضرين يجمعون بين المعرفة الأكاديمية والخبرة العملية لمساعدتك على التعلم والتطور وتحقيق أهدافك.",
                "Learn from instructors who combine academic knowledge with practical experience to help you reach your goals.",
              )}
            </p>
            {(available > 0 || q) && (
              <form
                id="directory-search"
                className={s.heroSearch}
                action="/instructors"
              >
                {en && <input type="hidden" name="lang" value="en" />}
                <input
                  type="search"
                  defaultValue={q}
                  name="q"
                  maxLength={100}
                  placeholder={t(
                    "ابحث بالاسم أو التخصص أو المهارة",
                    "Search by name, specialization or skill",
                  )}
                  aria-label={t("البحث عن محاضر", "Find instructors")}
                />
                <button>{t("بحث", "Search")}</button>
              </form>
            )}
          </div>

          <aside
            className={s.heroHighlights}
            aria-label={t("إحصائيات المحاضرين", "Instructor highlights")}
          >
            <div className={s.heroStatBox}>
              <strong>{available}</strong>
              <span>{t("محاضر معتمد", "Verified instructors")}</span>
            </div>
            <div className={s.heroStatBox}>
              <strong>{fields.length}</strong>
              <span>{t("تخصصات ومسارات", "Teaching fields")}</span>
            </div>
            <div className={s.heroStatWide}>
              <i aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                  <path d="M6 12v5c3 2 9 2 12 0v-5" />
                </svg>
              </i>
              <span>
                {t(
                  "كل محاضر يراجع ملفه وكورساته فريق الأكاديمية لضمان محتوى منظم ونتائج حقيقية للطلاب.",
                  "Every instructor profile and course is reviewed by the academy team for structured, measurable learning.",
                )}
              </span>
            </div>
          </aside>
        </div>
      </section>

      <section className={`container ${s.catalogSection}`}>
        <div className={s.toolbar}>
          <div className={s.toolbarGroup}>
            <strong className={s.countPill}>
              {t("عدد المحاضرين", "Instructors")} · {total}
            </strong>
            {available > 0 &&
              (field || (available >= 4 && fields.length > 1)) && (
                <FieldSelect
                  form="directory-search"
                  name="field"
                  defaultValue={field}
                  aria-label={t("التخصص", "Specialization")}
                >
                  <option value="">
                    {t("كل التخصصات", "All specializations")}
                  </option>
                  {fields.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </FieldSelect>
              )}
          </div>

          <div className={s.toolbarGroup}>
            {(q || field || page > 1) && (
              <Link className={s.toolbarReset} href={base}>
                {t("مسح الفلاتر", "Reset filters")}
              </Link>
            )}
            <Link href={href(page, !en)}>{en ? "العربية" : "English"}</Link>
          </div>
        </div>

        <div className={gridClass}>
          {items.map((person) => (
            <PersonCard key={person.slug} person={person} en={en} />
          ))}
        </div>

        {!items.length && (
          <div className="student-empty">
            <h2>
              {!available
                ? t(
                    "ملفات المحاضرين قيد التجهيز",
                    "Instructor profiles are coming soon",
                  )
                : t("لا توجد نتائج مطابقة", "No matching instructors")}
            </h2>
            <Link href={available ? base : "/courses"}>
              {available
                ? t("عرض كل المحاضرين", "View all instructors")
                : t("تصفّح الكورسات", "Browse courses")}
            </Link>
          </div>
        )}

        {(page > 1 || page * pageSize < total) && (
          <nav className={s.pager} aria-label={t("التنقل بين الصفحات", "Pagination")}>
            {page > 1 && (
              <Link href={href(page - 1)}>{t("السابق", "Previous")}</Link>
            )}
            {page * pageSize < total && (
              <Link href={href(page + 1)}>{t("التالي", "Next")}</Link>
            )}
          </nav>
        )}
      </section>

      <SiteFooter en={en} />
    </main>
  );
}
