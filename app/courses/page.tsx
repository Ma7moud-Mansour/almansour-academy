import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { getUpcomingCourse, whatsappBookingLink } from "../cohort";
import { calculatePrice, formatEgp } from "../pricing";
import { getPublicCourses, getPublicTestimonials } from "../public-content";
import { absoluteUrl, SITE_NAME } from "../seo";
import SiteFooter from "../site-footer";
import SiteHeader from "../site-header";
import { getStudent } from "../student-session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "الكورسات",
  description: "تصفح كورسات منصة المنصور العملية لطلاب الجامعات، أو اسأل عن مواعيد الدفعة الجاية والحجز.",
  alternates: { canonical: "/courses" },
  openGraph: { title: "كورسات منصة المنصور", description: "كورسات عملية منظمة في البرمجة والتقنية لطلاب الجامعات.", url: "/courses" },
};

type SearchParams = { category?: string | string[]; q?: string | string[] };
type Course = Awaited<ReturnType<typeof getPublicCourses>>[number];

export default async function CoursesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [student, allCourses, query, testimonials] = await Promise.all([
    getStudent(), getPublicCourses(), searchParams, getPublicTestimonials(),
  ]);

  if (!allCourses.length) {
    const upcoming = getUpcomingCourse();
    return (
      <main dir="rtl">
        <SiteHeader student={student} showReviews={testimonials.length > 0} />
        <section className="catalog-hero cohort-hero">
          <div className="container">
            <div className="cohort-content">
              {upcoming && <span>كورس الدفعة الجاية</span>}
              <h1>{upcoming?.title ?? "كورسات الدفعة الجاية"}</h1>
              <p>{upcoming?.outcome ?? "بنجهّز كورسات عملية في البرمجة والذكاء الاصطناعي لطلاب الجامعات. اسألنا عن الكورسات المتاحة ومواعيد الحجز."}</p>
              {upcoming && <p className="cohort-audience"><strong>مناسب لـ</strong> {upcoming.audience}</p>}
              <a className="primary" href={whatsappBookingLink(upcoming?.title)} target="_blank" rel="noopener noreferrer">
                اسأل عن الدفعة الجاية على واتساب <span aria-hidden="true">←</span>
              </a>
            </div>
          </div>
        </section>
        <SiteFooter />
      </main>
    );
  }

  const category = clean(query.category);
  const queryText = clean(query.q);
  const search = queryText.toLocaleLowerCase("ar");
  const categories = [...new Set(allCourses.map((course) => course.categoryName).filter((name): name is string => Boolean(name)))];
  const courses = allCourses.filter((course) =>
    (!category || course.categoryName === category) &&
    (!search || `${course.title} ${course.description} ${course.tag} ${course.categoryName ?? ""}`.toLocaleLowerCase("ar").includes(search)),
  );
  const nonce = (await headers()).get("x-nonce") || undefined;
  const structuredData = {
    "@context": "https://schema.org", "@type": "ItemList", name: `كورسات ${SITE_NAME}`,
    itemListElement: allCourses.map((course, index) => ({
      "@type": "ListItem", position: index + 1,
      item: {
        "@type": "Course", name: course.title, description: course.description,
        url: absoluteUrl(`/courses/${course.slug}`), provider: { "@type": "Organization", name: SITE_NAME, url: absoluteUrl("/") },
      },
    })),
  };

  return (
    <main dir="rtl">
      <SiteHeader student={student} showReviews={testimonials.length > 0} />
      <script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
      <section className="catalog-hero">
        <div className="container">
          <h1>اختار الكورس اللي يناسب هدفك</h1>
          <p>كل كورس متقسم لوحدات ومحاضرات واضحة، مع واجبات واختبارات ومتابعة لتقدمك.</p>
          <form action="/courses" role="search" aria-label="البحث في الكورسات">
            {category && <input type="hidden" name="category" value={category} />}
            <input type="search" name="q" defaultValue={queryText} placeholder="ابحث باسم الكورس أو المهارة" aria-label="اسم الكورس أو المهارة" maxLength={100} />
            <button type="submit">بحث</button>
          </form>
        </div>
      </section>
      <section className="courses-catalog container" aria-label="الكورسات المتاحة">
        {categories.length > 0 && (
          <nav className="catalog-filters" aria-label="تصنيفات الكورسات">
            <Link className={category ? undefined : "active"} aria-current={category ? undefined : "page"} href={catalogFilter(queryText, "")}>كل الكورسات</Link>
            {categories.map((item) => <Link className={category === item ? "active" : undefined} aria-current={category === item ? "page" : undefined} href={catalogFilter(queryText, item)} key={item}>{item}</Link>)}
          </nav>
        )}
        {courses.length > 0 ? (
          <div className="course-grid">{courses.map((course) => <CourseCard key={course.id} course={course} />)}</div>
        ) : (
          <div className="student-empty"><h2>لا توجد نتائج مطابقة</h2><p>جرّب كلمة بحث أو تصنيفًا مختلفًا.</p><Link href="/courses">عرض كل الكورسات</Link></div>
        )}
      </section>
      <SiteFooter />
    </main>
  );
}

function CourseCard({ course }: { course: Course }) {
  const price = calculatePrice(course);
  return (
    <article className="course-card">
      <span className="course-tag">{course.categoryName || course.tag || course.level}</span>
      <h2>{course.title}</h2>
      <p>{course.description}</p>
      <div className="course-meta"><span>{course.lessonCount} محاضرة</span><span>{formatDuration(course.totalDurationMinutes)}</span></div>
      <div className="catalog-card-price">{price.discountActive && <s>{formatEgp(price.originalPrice)}</s>}<b>{formatEgp(price.finalPrice)}</b></div>
      <Link className="course-details-link" href={`/courses/${course.slug}`}>عرض تفاصيل الكورس <span aria-hidden="true">←</span></Link>
    </article>
  );
}

function formatDuration(minutes: number) {
  if (!minutes) return "مدة مرنة";
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  return hours ? `${hours} س${rest ? ` و${rest} د` : ""}` : `${rest} دقيقة`;
}

function clean(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] ?? "" : value ?? "").trim().slice(0, 100);
}

function catalogFilter(query: string, category: string) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (category) params.set("category", category);
  return params.size ? `/courses?${params}` : "/courses";
}
