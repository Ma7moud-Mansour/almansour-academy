import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import CourseCard from "./course-card";
import { catalogKeys, getPublicCourses } from "../public-content";
import { absoluteUrl, SITE_NAME } from "../seo";
import SiteFooter from "../site-footer";
import SiteHeader from "../site-header";
import { getStudent } from "../student-session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "الكورسات",
  description:
    "تصفح كورسات منصة المنصور العملية لطلاب الجامعات، واعرف محتوى كل كورس ومدته وسعره قبل الاشتراك.",
  alternates: { canonical: "/courses" },
  openGraph: {
    title: "كورسات منصة المنصور",
    description: "كورسات عملية منظمة في البرمجة والتقنية لطلاب الجامعات.",
    url: "/courses",
  },
};

export default async function CoursesPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string; page?: string }>;
}) {
  const [student, allCourses, query, nonce] = await Promise.all([
    getStudent(),
    searchParams.then(({ q }) => catalogKeys(Boolean(clean(q)))),
    searchParams,
    headers().then((value) => value.get("x-nonce") || undefined),
  ]);
  const category = clean(query.category);
  const rawSearch = clean(query.q);
  const search = rawSearch.toLocaleLowerCase("ar");
  const categories = [
    ...new Set(
      allCourses
        .map((course) => course.categoryName)
        .filter((value): value is string => Boolean(value)),
    ),
  ];
  const courses = allCourses.filter(
    (course) =>
      (!category || course.categoryName === category) &&
      (!search ||
        `${course.title} ${course.description} ${course.tag} ${course.categoryName ?? ""}`
          .toLocaleLowerCase("ar")
          .includes(search)),
  );
  const pageSize = 24;
  const pages = Math.ceil(courses.length / pageSize);
  const page = Math.max(
    1,
    Math.min(pages, Number.parseInt(clean(query.page), 10) || 1),
  );
  const start = (page - 1) * pageSize;
  const pageIds = courses.slice(start, start + pageSize).map((course) => course.id);
  // Recheck publication and suspension when fetching details for the page.
  const visible = pageIds.length
    ? await getPublicCourses(undefined, undefined, pageIds)
    : [];
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `كورسات ${SITE_NAME}`,
    itemListElement: visible.map((course, index) => ({
      "@type": "ListItem",
      position: start + index + 1,
      item: {
        "@type": "Course",
        name: course.title,
        description: course.description,
        url: absoluteUrl(`/courses/${course.slug}`),
        provider: {
          "@type": "Organization",
          name: SITE_NAME,
          url: absoluteUrl("/"),
        },
      },
    })),
  };

  return (
    <main dir="rtl">
      <SiteHeader student={student} />
      <script
        nonce={nonce}
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />
      <section className="catalog-hero">
        <div className="container">
          <span>تعلّم في وقتك</span>
          <h1>اختار الكورس اللي يناسب هدفك</h1>
          <p>
            كل كورس متقسم لوحدات ومحاضرات واضحة، مع واجبات واختبارات ومتابعة
            لتقدمك.
          </p>
          {!!allCourses.length && (
            <form action="/courses">
              {category && (
                <input type="hidden" name="category" value={category} />
              )}
              <input
                name="q"
                defaultValue={rawSearch}
                placeholder="ابحث باسم الكورس أو المهارة"
                maxLength={100}
                aria-label="ابحث في الكورسات"
              />
              <button type="submit">بحث</button>
            </form>
          )}
        </div>
      </section>

      <section className="courses-catalog container">
        {!!allCourses.length && (
          <nav className="catalog-filters" aria-label="تصنيفات الكورسات">
            <Link
              className={!category ? "active" : ""}
              href={filterHref("", rawSearch)}
            >
              كل الكورسات
            </Link>
            {categories.map((item) => (
              <Link
                className={category === item ? "active" : ""}
                href={filterHref(item, rawSearch)}
                key={item}
              >
                {item}
              </Link>
            ))}
          </nav>
        )}

        <div className="course-grid">
          {visible.map((course, index) => (
            <CourseCard key={course.id} course={course} index={start + index} />
          ))}
        </div>

        {pages > 1 && (
          <nav
            className="catalog-filters catalog-pages"
            aria-label="صفحات الكورسات"
          >
            {page > 1 && (
              <Link rel="prev" href={filterHref(category, rawSearch, page - 1)}>
                السابق
              </Link>
            )}
            <span>
              صفحة {page} من {pages}
            </span>
            {page < pages && (
              <Link rel="next" href={filterHref(category, rawSearch, page + 1)}>
                التالي
              </Link>
            )}
          </nav>
        )}

        {!courses.length && (
          <div className="student-empty">
            {allCourses.length ? (
              <>
                <h2>مفيش نتائج مطابقة للبحث</h2>
                <p>جرّب كلمة بحث تانية أو اختار تصنيف مختلف.</p>
                <Link href="/courses">عرض كل الكورسات</Link>
              </>
            ) : (
              <>
                <h2>الكورسات قيد التجهيز</h2>
                <p>
                  شغالين حاليًا على تجهيز أول مجموعة كورسات. تواصل معانا لمعرفة
                  مواعيد الإطلاق والحجز.
                </p>
                <a
                  href="https://wa.me/201099602388"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  تواصل عبر واتساب
                </a>
              </>
            )}
          </div>
        )}
      </section>
      <SiteFooter />
    </main>
  );
}

function filterHref(category: string, q: string, page = 1) {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/courses?${qs}` : "/courses";
}

function clean(value: unknown) {
  return String(value ?? "")
    .trim()
    .slice(0, 100);
}
