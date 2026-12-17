"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { calculatePrice, formatEgp } from "./pricing";
import SiteFooter from "./site-footer";
import SiteHeader from "./site-header";

const Icon = ({ name }: { name: string }) => {
  const paths: Record<string, ReactNode> = {
    play: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m10 8 6 4-6 4Z" />
      </>
    ),
    code: <path d="m8 9-4 3 4 3M16 9l4 3-4 3M14 5l-4 14" />,
    users: (
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    ),
    check: <path d="m5 12 4 4L19 6" />,
    arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    star: (
      <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z" />
    ),
  };
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {paths[name]}
    </svg>
  );
};

type PublicCourse = {
  instructorSlug: string | null;
  instructorName: string | null;
  id: number;
  title: string;
  slug: string;
  description: string;
  thumbnailUrl?: string | null;
  categoryName: string | null;
  tag: string;
  level: string;
  pricePiasters: number;
  discountType: "percentage" | "fixed" | null;
  discountValue: number;
  discountStartsAt: Date | string | null;
  discountEndsAt: Date | string | null;
  lessonCount: number;
  totalDurationMinutes: number;
};

const fallbackFaqs: [string, string][] = [
  [
    "هل الكورسات مناسبة لو أنا لسه مبتدئ؟",
    "أيوة، كل كورس موضّح مستواه ومتطلباته، والمحتوى بيبدأ معاك من الأساس قبل التطبيق العملي.",
  ],
  [
    "المحاضرات بتكون لايف ولا مسجلة؟",
    "نوع كل محاضرة بيكون واضح جوه الكورس؛ سواء كانت فيديو مسجّل أو محتوى مقروء أو بث مباشر حسب خطة الكورس.",
  ],
  [
    "هل فيه متابعة للواجبات والاختبارات؟",
    "كل كورس فيه واجبات واختبارات بتظهر جوه صفحة التعلم، وتقدر تتابع محاولاتك ونتائجك من حسابك في أي وقت.",
  ],
];

type CurrentStudent = { id: number; fullName: string; email: string };

type Props = {
  featured: React.ReactNode;
  courses: PublicCourse[];
  faqs: { question: string; answer: string }[];
  testimonials: { studentName: string; studentLevel: string; quote: string }[];
  student: CurrentStudent | null;
};

export default function HomeClient({
  courses,
  featured,
  faqs: faqRows,
  testimonials,
  student,
}: Props) {
  const faqs = faqRows.length
    ? faqRows.map((item) => [item.question, item.answer] as [string, string])
    : fallbackFaqs;
  const go = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };
  const sampleCourseHref = courses[0]
    ? `/courses/${courses[0].slug}`
    : "/instructors";

  return (
    <main dir="rtl">
      <SiteHeader student={student} />

      <section className="hero" id="home">
        <div className="hero-grid container">
          <div className="hero-copy">
            <p className="eyebrow">كورسات عملية لطلاب الجامعات</p>
            <h1>
              البرمجة مش مادة <em>البرمجة طريقة تفكير.</em>
            </h1>
            <p>
              طوّر مهاراتك في البرمجة والذكاء الاصطناعي بأسلوب بسيط وعملي، من
              خلال كورسات متدرجة مصممة لتناسب طالب الجامعة.
            </p>
            <div className="hero-actions">
              <Link
                className="primary"
                href={courses.length ? "/courses" : "/instructors"}
              >
                {courses.length ? "استكشف الكورسات" : "تعرّف على محاضرينا"}{" "}
                <Icon name="arrow" />
              </Link>
              <button
                type="button"
                className="watch"
                onClick={() => go("method")}
              >
                <span>
                  <Icon name="play" />
                </span>{" "}
                اكتشف نظامنا
              </button>
            </div>
            <div className="trust">
              <div className="avatars">
                <span>Py</span>
                <span>AI</span>
                <span>JS</span>
                <span>+</span>
              </div>
              <div>
                <b>مسارات عملية</b>
                <small>من الأساس لحد التطبيق</small>
              </div>
              <div className="rating">
                <Icon name="star" />
                <b>تقدم محفوظ</b>
              </div>
            </div>
          </div>

          <div className="hero-visual" aria-label="تجربة تعلم البرمجة">
            <div className="orange-shape" />
            <div className="dot-grid" aria-hidden="true">
              •••
              <br />
              •••
              <br />
              •••
            </div>
            <div className="code-window">
              <div className="window-top">
                <i />
                <i />
                <i />
                <span>first_program.py</span>
              </div>
              <pre>
                <span>01</span> <b>def</b> <em>start_journey</em>():
                {`\n`}
                <span>02</span>
                {"   "}dream = <q>&quot;مبرمج&quot;</q>
                {`\n`}
                <span>03</span>
                {"   "}effort = <q>&quot;كل يوم&quot;</q>
                {`\n`}
                <span>04</span>
                {"   "}
                <b>return</b> dream + effort
                {`\n\n`}
                <span>06</span> start_journey()
                <i className="cursor" />
              </pre>
              <div className="output">
                <span>✓</span> أنت جاهز تبدأ!
              </div>
            </div>
            <div className="float-card card-one">
              <span>
                <Icon name="code" />
              </span>
              <div>
                <b>تعلم بالتطبيق</b>
                <small>مش مجرد مشاهدة</small>
              </div>
            </div>
            <div className="float-card card-two">
              <span>
                <Icon name="users" />
              </span>
              <div>
                <b>متابعة مستمرة</b>
                <small>إنت مش لوحدك</small>
              </div>
            </div>
          </div>
        </div>
        <div className="hero-strip">
          <div className="container">
            <span>
              <Icon name="check" />
              شرح بسيط وواضح
            </span>
            <span>
              <Icon name="check" />
              تطبيقات ومشروعات
            </span>
            <span>
              <Icon name="check" />
              متابعة وواجبات
            </span>
            <span>
              <Icon name="check" />
              محتوى متاح 24/7
            </span>
          </div>
        </div>
      </section>

      <section className="section courses" id="courses">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="kicker">اختار مسارك</span>
              <h2>
                كورسات عملية <em>لهدف واضح</em>
              </h2>
            </div>
            <p>
              كل كورس متقسم لوحدات ومحاضرات، ومعاه واجبات واختبارات ومتابعة
              حقيقية لتقدمك.
            </p>
          </div>
          <div className="course-grid">
            {courses.slice(0, 6).map((course, i) => {
              const price = calculatePrice(course);
              const discountPercent =
                price.discountActive && price.originalPrice > 0
                  ? Math.round(
                      ((price.originalPrice - price.finalPrice) /
                        price.originalPrice) *
                        100,
                    )
                  : 0;
              return (
                <article className="course-card" key={course.id}>
                  {course.thumbnailUrl ? (
                    <div
                      className="course-thumb"
                      role="img"
                      aria-label={`غلاف كورس ${course.title}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={course.thumbnailUrl}
                        alt=""
                        loading="lazy"
                        decoding="async"
                      />
                      {discountPercent > 0 && (
                        <span className="discount-badge">
                          خصم {discountPercent}%
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className={`course-icon c${i % 3}`}>
                      {String(i + 1).padStart(2, "0")}
                      {discountPercent > 0 && (
                        <span className="discount-badge">
                          خصم {discountPercent}%
                        </span>
                      )}
                    </div>
                  )}
                  <span className="course-tag">
                    {course.categoryName || course.tag || course.level}
                  </span>
                  <h3>{course.title}</h3>
                  {course.instructorSlug && (
                    <Link
                      className="course-author"
                      href={`/instructors/${course.instructorSlug}`}
                    >
                      {course.instructorName}
                    </Link>
                  )}
                  <p>{course.description}</p>
                  <div className="course-meta">
                    <span>
                      <Icon name="play" />
                      {course.lessonCount} محاضرة
                    </span>
                    <span>
                      <Icon name="clock" />
                      {formatDuration(course.totalDurationMinutes)}
                    </span>
                  </div>
                  <div className="catalog-card-price">
                    {price.discountActive && (
                      <s>{formatEgp(price.originalPrice)}</s>
                    )}
                    <b>{formatEgp(price.finalPrice)}</b>
                  </div>
                  <Link
                    className="course-details-link"
                    href={`/courses/${course.slug}`}
                  >
                    اعرف التفاصيل <Icon name="arrow" />
                  </Link>
                </article>
              );
            })}
            {!courses.length && (
              <div className="student-empty">
                <h3>الكورسات هتتنشر هنا قريبًا</h3>
                <a href="https://wa.me/201099602388">
                  اسأل عن مواعيد الدفعة الأولى
                </a>
              </div>
            )}
          </div>
          {!!courses.length && (
            <div className="all-courses-link">
              <Link href="/courses">عرض كل الكورسات</Link>
            </div>
          )}
        </div>
      </section>

      {featured}
      <section className="section method" id="method">
        <div className="container method-grid">
          <div className="method-copy">
            <span className="kicker">نظام المنصور</span>
            <h2>
              من أول شرح لحد ما
              <br />
              <em>تكتب الكود بنفسك</em>
            </h2>
            <p>
              مش بنحفظك إجابات. بنبني معاك الأساس، وبعدها نخليك تجرب وتغلط وتفهم
              لحد ما توصل للحل بنفسك.
            </p>
            <div className="steps">
              {[
                ["01", "افهم الفكرة", "شرح مبسط بأمثلة من الواقع"],
                ["02", "شوف التطبيق", "حل مباشر خطوة بخطوة"],
                ["03", "جرّب بنفسك", "واجبات وتدريبات متدرجة"],
                ["04", "تابع تقدمك", "نتائج واضحة ومحاولات محفوظة"],
              ].map((x) => (
                <div className="step" key={x[0]}>
                  <b>{x[0]}</b>
                  <div>
                    <h3>{x[1]}</h3>
                    <p>{x[2]}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="method-panel">
            <div className="lesson-head">
              <span>معاينة تجربة التعلم</span>
              <b>{courses[0]?.title || "تعرّف على فريق التدريس"}</b>
            </div>
            <Link
              href={sampleCourseHref}
              className="video-box"
              aria-label={
                courses.length
                  ? "تصفح محتوى الكورس والمعاينات المجانية"
                  : "تعرّف على فريق التدريس"
              }
            >
              <span className="video-play-btn" aria-hidden="true">
                <Icon name="play" />
              </span>
              <span className="video-duration">
                {courses.length ? "استكشف المنهج" : "المحاضرون"}
              </span>
            </Link>
            <div className="progress-label">
              <b>تقدمك في المسار</b>
              <span>68%</span>
            </div>
            <div className="progress">
              <i />
            </div>
            <div className="next">
              <span>
                <Icon name="check" />
              </span>
              <div>
                <b>تقدمك بيتسجل تلقائيًا</b>
                <small>كمّل باقي المحاضرات وراجع نتائجك من حسابك</small>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section reviews" id="reviews">
        <div className="container">
          <div className="section-head centered">
            <div>
              <span className="kicker">تجارب حقيقية</span>
              <h2>طلابنا بيقولوا إيه؟</h2>
            </div>
          </div>
          {testimonials.length ? (
            <div className="review-grid">
              {testimonials.map((r, i) => (
                <article className="review-card" key={`${r.studentName}-${i}`}>
                  <div className="stars" aria-label="تقييم 5 من 5">
                    ★★★★★
                  </div>
                  <p>“{r.quote}”</p>
                  <div className="student">
                    <span>{r.studentName[0]}</span>
                    <div>
                      <b>{r.studentName}</b>
                      <small>{r.studentLevel}</small>
                    </div>
                    <em aria-hidden="true">{String(i + 1).padStart(2, "0")}</em>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="student-empty">
              <h3>آراء الطلاب هتظهر هنا قريبًا</h3>
              <p>
                بننشر فقط التجارب الحقيقية اللي اتأكدنا منها بعد تجربة الكورسات.
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="section faq" id="faq">
        <div className="container faq-grid">
          <div>
            <span className="kicker">قبل ما تبدأ</span>
            <h2>
              أسئلة بتتكرر
              <br />
              <em>وإجاباتها</em>
            </h2>
            <p>
              لو عندك سؤال تاني، كلمنا وإحنا هنرد عليك ونساعدك تختار البداية
              المناسبة ليك.
            </p>
          </div>
          <HomeFAQ faqs={faqs} />
        </div>
      </section>

      <section className="cta-section" id="join">
        <div className="container cta-box">
          <div>
            <span>جاهز تبدأ؟</span>
            <h2>
              مستقبلك في البرمجة
              <br />
              يبدأ من هنا.
            </h2>
            <p>احجز مكانك دلوقتي وابدأ رحلة حقيقية من الفهم للتطبيق.</p>
          </div>
          <div className="cta-actions">
            <a href="tel:01099602388" className="cta-white">
              <span dir="ltr">01099602388</span> <small>للحجز والاستفسار</small>
            </a>
            <a
              href="https://wa.me/201099602388"
              target="_blank"
              rel="noopener noreferrer"
              className="cta-outline"
            >
              تواصل واتساب <Icon name="arrow" />
            </a>
          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}

function formatDuration(minutes: number) {
  if (!minutes) return "مدة مرنة";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours} س${rest ? ` و${rest} د` : ""}` : `${rest} دقيقة`;
}

// FAQ interactions should not re-render course cards, navigation or testimonials.
function HomeFAQ({faqs}:{faqs:[string,string][]}){
  const [faq, setFaq] = useState(0);
  return (
          <div className="accordion">
            {faqs.map((x, i) => (
              <div
                className={`faq-item ${faq === i ? "active" : ""}`}
                key={x[0]}
              >
                <button
                  type="button"
                  onClick={() => setFaq(faq === i ? -1 : i)}
                  aria-expanded={faq === i}
                >
                  <b>{x[0]}</b>
                  <span aria-hidden="true">{faq === i ? "−" : "+"}</span>
                </button>
                {faq === i && <p>{x[1]}</p>}
              </div>
            ))}
          </div>
  );
}
