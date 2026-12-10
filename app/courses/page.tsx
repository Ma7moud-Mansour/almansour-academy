import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { calculatePrice, formatEgp } from "../pricing";
import { getPublicCourses } from "../public-content";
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
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  const [student, allCourses, query, nonce] = await Promise.all([
    getStudent(),
    getPublicCourses(),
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
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `كورسات ${SITE_NAME}`,
    itemListElement: allCourses.map((course, index) => ({
      "@type": "ListItem",
      position: index + 1,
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
          <form action="/courses">
            {category && <input type="hidden" name="category" value={category} />}
            <input
              name="q"
              defaultValue={rawSearch}
              placeholder="ابحث باسم الكورس أو المهارة"
              maxLength={100}
              aria-label="ابحث في الكورسات"
            />
            <button type="submit">بحث</button>
          </form>
        </div>
      </section>

      <section className="courses-catalog container">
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

        <div className="course-grid">
          {courses.map((course, index) => (
            <CourseCard key={course.id} course={course} index={index} />
          ))}
        </div>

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

type Course = Awaited<ReturnType<typeof getPublicCourses>>[number];

function CourseCard({ course, index }: { course: Course; index: number }) {
  const price = calculatePrice(course);
  const discountPercent =
    price.discountActive && price.originalPrice > 0
      ? Math.round(
          ((price.originalPrice - price.finalPrice) / price.originalPrice) *
            100,
        )
      : 0;
  return (
    <article className="course-card">
      {course.thumbnailUrl ? (
        <div
          className="course-thumb"
          role="img"
          aria-label={`غلاف كورس ${course.title}`}
          style={{
            backgroundImage: `url(${JSON.stringify(course.thumbnailUrl)})`,
          }}
        >
          {discountPercent > 0 && (
            <span className="discount-badge">خصم {discountPercent}%</span>
          )}
        </div>
      ) : (
        <div className={`course-icon c${index % 3}`}>
          {String(index + 1).padStart(2, "0")}
          {discountPercent > 0 && (
            <span className="discount-badge">خصم {discountPercent}%</span>
          )}
        </div>
      )}
      <span className="course-tag">
        {course.categoryName || course.tag || course.level}
      </span>
      <h2>{course.title}</h2>
      <p>{course.description}</p>
      <div className="course-meta">
        <span>{course.lessonCount} محاضرة</span>
        <span>{formatDuration(course.totalDurationMinutes)}</span>
      </div>
      <div className="catalog-card-price">
        {price.discountActive && <s>{formatEgp(price.originalPrice)}</s>}
        <b>{formatEgp(price.finalPrice)}</b>
      </div>
      <Link className="course-details-link" href={`/courses/${course.slug}`}>
        عرض تفاصيل الكورس <span aria-hidden="true">←</span>
      </Link>
    </article>
  );
}

function filterHref(category: string, q: string) {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (q) params.set("q", q);
  const qs = params.toString();
  return qs ? `/courses?${qs}` : "/courses";
}

function formatDuration(minutes: number) {
  if (!minutes) return "مدة مرنة";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours} س${rest ? ` و${rest} د` : ""}` : `${rest} دقيقة`;
}

function clean(value: unknown) {
  return String(value ?? "")
    .trim()
    .slice(0, 100);
}
