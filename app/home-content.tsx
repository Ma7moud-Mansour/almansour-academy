import Link from "next/link";
import LessonPreview from "./lesson-preview";
import { calculatePrice, formatEgp } from "./pricing";
import type { getHomepageContent } from "./public-content";
import SiteFooter from "./site-footer";
import SiteHeader from "./site-header";

const fallbackFaqs = [
  { question: "هل الكورسات مناسبة لو أنا لسه مبتدئ؟", answer: "أيوه، كل كورس موضح مستواه ومتطلباته، والمحتوى بيبدأ معاك من الأساس قبل التطبيق العملي." },
  { question: "المحاضرات بتكون لايف ولا مسجلة؟", answer: "نوع كل محاضرة بيكون موضح داخل الكورس، سواء فيديو مسجل أو محتوى مقروء أو بث مباشر." },
  { question: "هل فيه متابعة للواجبات؟", answer: "لو الكورس فيه واجبات أو اختبارات، هتلاقيها في صفحة التعلّم وتقدر تتابع محاولاتك ونتائجك من حسابك." },
];

const steps = [
  ["افهم الفكرة", "شرح مبسط بأمثلة من الواقع"],
  ["شوف التطبيق", "حل مباشر خطوة بخطوة"],
  ["جرّب بنفسك", "واجبات وتدريبات متدرجة"],
  ["تابع تقدمك", "نتائج واضحة ومحاولات محفوظة"],
];

type Props = Awaited<ReturnType<typeof getHomepageContent>> & {
  student: { fullName: string } | null;
};

export default function HomeContent({ courses, faqs, testimonials, preview, student }: Props) {
  return (
    <main dir="rtl">
      <SiteHeader student={student} showReviews={testimonials.length > 0} />

      <section className="hero" id="home">
        <div className="hero-grid container">
          <div className="hero-copy">
            <p className="hero-audience">كورسات عملية لطلاب الجامعات</p>
            <h1>البرمجة مش مادة<br /><em>البرمجة طريقة تفكير.</em></h1>
            <p>طوّر مهاراتك في البرمجة والذكاء الاصطناعي بأسلوب بسيط وعملي، من خلال كورسات متدرجة تناسب طالب الجامعة.</p>
            <div className="hero-actions">
              <Link className="primary" href="/courses">{courses.length ? "استكشف الكورسات" : "الكورسات والدفعة الجاية"} <span aria-hidden="true">←</span></Link>
              {!preview && <a className="hero-method-link" href="#method">اعرف نظام الدراسة</a>}
            </div>
          </div>

          {preview ? <LessonPreview preview={preview} onHome /> : (
            <figure className="hero-demo">
              <figcaption>مثال برمجي · جمع رقمين في Python</figcaption>
              <pre dir="ltr" lang="en"><code><span>first_number</span> = 3{"\n"}<span>second_number</span> = 5{"\n\n"}print(first_number + second_number)</code></pre>
              <div className="hero-demo-output">الناتج <output dir="ltr">8</output></div>
            </figure>
          )}
        </div>
      </section>

      {courses.length > 0 && (
        <section className="section courses" id="courses">
          <div className="container">
            <div className="section-head"><h2>كورسات المنصور</h2></div>
            <div className="course-grid">
              {courses.slice(0, 6).map((course) => {
                const price = calculatePrice(course);
                return (
                  <article className="course-card" key={course.id}>
                    <span className="course-tag">{course.categoryName || course.tag || course.level}</span>
                    <h3>{course.title}</h3>
                    <p>{course.description}</p>
                    <div className="course-meta">
                      <span>{course.lessonCount} محاضرة</span>
                      <span>{price.discountActive && <s>{formatEgp(price.originalPrice)}</s>} {formatEgp(price.finalPrice)}</span>
                    </div>
                    <Link className="course-details-link" href={`/courses/${course.slug}`}>اعرف التفاصيل <span aria-hidden="true">←</span></Link>
                  </article>
                );
              })}
            </div>
            <div className="all-courses-link"><Link href="/courses">عرض كل الكورسات</Link></div>
          </div>
        </section>
      )}

      <section className="section method" id="method">
        <div className="container method-grid">
          <div className="method-copy">
            <h2>من أول شرح لحد ما<br /><em>تكتب الكود بنفسك</em></h2>
            <p>بنبني معاك الأساس، وبعدها بنسيب لك مساحة تجرّب وتغلط وتفهم لحد ما توصل للحل بنفسك.</p>
          </div>
          <ol className="steps">
            {steps.map(([title, description], index) => (
              <li className="step" key={title}><b aria-hidden="true">{index + 1}</b><div><h3>{title}</h3><p>{description}</p></div></li>
            ))}
          </ol>
        </div>
      </section>

      {testimonials.length > 0 && (
        <section className="section reviews" id="reviews">
          <div className="container">
            <div className="section-head centered"><h2>طلابنا بيقولوا إيه؟</h2></div>
            <div className="review-grid">
              {testimonials.map((review) => (
                <figure className="review-card" key={review.id}>
                  <blockquote>“{review.quote}”</blockquote>
                  <figcaption className="student"><div><b>{review.studentName}</b>{review.studentLevel && <small>{review.studentLevel}</small>}</div></figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="section faq" id="faq">
        <div className="container faq-grid">
          <h2>الأسئلة الشائعة</h2>
          <div className="accordion">
            {(faqs.length ? faqs : fallbackFaqs).map(({ question, answer }, index) => (
              <details className="faq-item" key={question} name="home-faq" open={index === 0}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
