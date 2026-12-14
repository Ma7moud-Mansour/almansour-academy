import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { calculatePrice, formatEgp } from "../../pricing";
import { getPublicCourse } from "../../public-content";
import { absoluteUrl, SITE_NAME, truncateDescription } from "../../seo";
import SiteFooter from "../../site-footer";
import SiteHeader from "../../site-header";
import { canAccessCourse } from "../../student-content";
import { getStudent } from "../../student-session";
import { lookup } from "../../instructors/data";
import { Byline } from "../../instructors/person";
import CourseCheckout from "./course-checkout";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ courseSlug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseSlug } = await params;
  const course = await getPublicCourse(courseSlug);
  if (!course) return { title: "الكورس غير موجود" };
  const description = truncateDescription(course.description);
  const canonical = `/courses/${course.slug}`;
  const image = course.thumbnailUrl || "/opengraph-image";
  return {
    title: course.title,
    description,
    alternates: { canonical },
    openGraph: {
      title: course.title,
      description,
      url: canonical,
      type: "website",
      images: [{ url: image, alt: course.title }],
    },
    twitter: {
      card: "summary_large_image",
      title: course.title,
      description,
      images: [image],
    },
  };
}

export default async function CoursePage({ params }: Props) {
  const { courseSlug } = await params;
  const course = await getPublicCourse(courseSlug);
  if (!course) notFound();
  const [student, instructor, nonce] = await Promise.all([
    getStudent(),
    course.instructorSlug ? lookup(course.instructorSlug) : null,
    headers().then((value) => value.get("x-nonce") || undefined),
  ]);
  const enrolled = student ? await canAccessCourse(student, course.id) : false;
  const price = calculatePrice(course);
  const discountPercent =
    price.discountActive && price.originalPrice > 0
      ? Math.round(
          ((price.originalPrice - price.finalPrice) / price.originalPrice) *
            100,
        )
      : 0;
  const canonical = absoluteUrl(`/courses/${course.slug}`);
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Course",
    "@id": `${canonical}#course`,
    name: course.title,
    description: course.description,
    url: canonical,
    inLanguage: course.language,
    provider: {
      "@type": "Organization",
      name: SITE_NAME,
      url: absoluteUrl("/"),
    },
    educationalLevel: course.level,
    offers: {
      "@type": "Offer",
      price: (price.finalPrice / 100).toFixed(2),
      priceCurrency: "EGP",
      availability: "https://schema.org/InStock",
      url: canonical,
    },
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

      <section className="course-detail-hero">
        <div className="container course-detail-grid">
          <div>
            <Link href="/courses">← كل الكورسات</Link>
            <div>
              <span className="course-tag">
                {course.categoryName || course.tag || course.level}
              </span>
            </div>
            <h1>{course.title}</h1>
            <p>{course.description}</p>
            <div className="course-facts">
              <span>{course.lessonCount} محاضرة</span>
              <span>{formatDuration(course.totalDurationMinutes)}</span>
              <span>{course.level}</span>
              <span>{course.language}</span>
            </div>
            {instructor ? (
              <Byline person={instructor.person} />
            ) : (
              !course.instructorSlug &&
              course.instructorName && (
                <small>تقديم: {course.instructorName}</small>
              )
            )}
          </div>

          <aside className="course-enroll-card" id="enroll-card">
            {course.thumbnailUrl ? (
              <div
                className="course-cover"
                role="img"
                aria-label={`صورة ${course.title}`}
                style={{
                  backgroundImage: `url(${JSON.stringify(course.thumbnailUrl)})`,
                }}
              >
                {discountPercent > 0 && (
                  <span className="discount-badge">خصم {discountPercent}%</span>
                )}
              </div>
            ) : (
              <div className="course-cover fallback">
                {course.title.slice(0, 1)}
                {discountPercent > 0 && (
                  <span className="discount-badge">خصم {discountPercent}%</span>
                )}
              </div>
            )}

            {student && !enrolled && price.finalPrice > 0 ? (
              <CourseCheckout
                course={course}
                studentId={student.id}
                inline
                catalogPrice={price.originalPrice}
              />
            ) : (
              <>
                <div className="course-price">
                  {price.discountActive && (
                    <s>{formatEgp(price.originalPrice)}</s>
                  )}
                  <b>{formatEgp(price.finalPrice)}</b>
                </div>
                {enrolled ? (
                  <Link href={`/learn/${course.slug}`}>متابعة الكورس</Link>
                ) : student ? (
                  <a
                    href={`https://wa.me/201099602388?text=${encodeURIComponent(`أريد الاشتراك في كورس ${course.title}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    اطلب الاشتراك عبر واتساب
                  </a>
                ) : (
                  <Link
                    href={`/signup?next=${encodeURIComponent(`/courses/${course.slug}`)}`}
                  >
                    أنشئ حسابًا للبدء
                  </Link>
                )}
                {!student && price.finalPrice > 0 && (
                  <Link
                    className="course-promo-signin"
                    href={`/signin?next=${encodeURIComponent(`/courses/${course.slug}`)}`}
                  >
                    سجّل الدخول لاستخدام كود خصم
                  </Link>
                )}
              </>
            )}
            <small>وصول إلى كل المحاضرات والواجبات والاختبارات</small>
          </aside>
        </div>
      </section>

      <section className="course-detail-body container">
        <div className="course-main-copy">
          {course.longDescription && (
            <section>
              <h2>عن الكورس</h2>
              <p className="preserve-lines">{course.longDescription}</p>
            </section>
          )}
          {course.outcomes.length > 0 && (
            <section>
              <h2>هتتعلّم إيه في الكورس؟</h2>
              <ul className="course-outcomes">
                {course.outcomes.map((outcome) => (
                  <li key={outcome}>✓ {outcome}</li>
                ))}
              </ul>
            </section>
          )}
          {course.requirements && (
            <section>
              <h2>متطلبات الكورس</h2>
              <p className="preserve-lines">{course.requirements}</p>
            </section>
          )}

          <section>
            <h2>محتوى الكورس</h2>
            <div className="public-curriculum">
              {course.modules.map((module, index) => (
                <details key={module.id} open={index === 0}>
                  <summary>
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    <div>
                      <b>{module.title}</b>
                      <small>{module.lessons.length} محاضرة</small>
                    </div>
                  </summary>
                  <div>
                    {module.description && <p>{module.description}</p>}
                    {module.lessons.map((lesson) => {
                      const lessonPath = `/learn/${course.slug}/lessons/${lesson.slug}`;
                      const previewHref = student
                        ? lessonPath
                        : `/signin?next=${encodeURIComponent(lessonPath)}`;
                      return (
                        <article key={lesson.id}>
                          <span aria-hidden="true">
                            {lesson.type === "video"
                              ? "▶"
                              : lesson.type === "article"
                                ? "▤"
                                : lesson.type === "live"
                                  ? "●"
                                  : "↓"}
                          </span>
                          <div>
                            <b>{lesson.title}</b>
                            <small>
                              {lesson.durationMinutes
                                ? `${lesson.durationMinutes} دقيقة`
                                : "مدة مرنة"}
                            </small>
                          </div>
                          {lesson.preview && (
                            <Link
                              href={previewHref}
                              className="preview-lesson-link"
                            >
                              معاينة مجانية ←
                            </Link>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </details>
              ))}
            </div>
            {!course.modules.length && <p>سيتم نشر خطة محتوى الكورس قريبًا.</p>}
          </section>

          {course.reviews.length > 0 && (
            <section>
              <h2>آراء الطلاب</h2>
              <div className="course-review-list">
                {course.reviews.map((review) => (
                  <article key={review.id}>
                    <div>
                      <b>{review.studentName}</b>
                      <span aria-label={`تقييم ${review.rating} من 5`}>
                        {"★".repeat(review.rating)}
                        {"☆".repeat(5 - review.rating)}
                      </span>
                    </div>
                    {review.comment && <p>{review.comment}</p>}
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="course-side-summary">
          <h3>الكورس يشمل</h3>
          <span>✓ {course.lessonCount} محاضرة منظمة</span>
          <span>✓ واجبات واختبارات حسب خطة الكورس</span>
          <span>✓ متابعة التقدم والنتائج</span>
          <span>✓ وصول من الموبايل والكمبيوتر</span>
          {course.rating && <span>★ {course.rating.toFixed(1)} من 5</span>}

          <div className="course-side-price">
            <small>السعر قبل كود الخصم</small>
            {price.discountActive && <s>{formatEgp(price.originalPrice)}</s>}
            <b>{formatEgp(price.finalPrice)}</b>
          </div>

          {enrolled ? (
            <Link className="course-side-cta" href={`/learn/${course.slug}`}>
              متابعة الكورس ←
            </Link>
          ) : student ? (
            <a className="course-side-cta" href="#enroll-card">
              اشترك في الكورس الآن
            </a>
          ) : (
            <Link
              className="course-side-cta"
              href={`/signup?next=${encodeURIComponent(`/courses/${course.slug}`)}`}
            >
              أنشئ حسابًا واشترك
            </Link>
          )}
        </aside>
      </section>
      <SiteFooter />
    </main>
  );
}

function formatDuration(minutes: number) {
  if (!minutes) return "مدة مرنة";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours
    ? `${hours} ساعة${rest ? ` و${rest} دقيقة` : ""}`
    : `${rest} دقيقة`;
}
