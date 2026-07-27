import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { calculatePrice, formatEgp } from "../../pricing";
import { getPublicMonth } from "../../public-content";
import { absoluteUrl, SITE_NAME, SITE_URL, truncateDescription } from "../../seo";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ monthSlug: string }> };

function yearLabel(year: "first" | "second") {
  return year === "first" ? "الصف الأول الثانوي" : "الصف الثاني الثانوي";
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { monthSlug } = await params;
  const month = await getPublicMonth(monthSlug);
  if (!month) return { title: "المحتوى غير موجود", robots: { index: false, follow: false } };

  const title = `${month.title} - ${yearLabel(month.academicYear)}`;
  const description = truncateDescription(month.description);
  const canonical = `/programs/${month.slug}`;
  const image = month.thumbnailUrl || "/opengraph-image";

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title: `${title} | ${SITE_NAME}`,
      description,
      url: canonical,
      type: "website",
      locale: "ar_EG",
      images: [{ url: image, alt: month.title }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | ${SITE_NAME}`,
      description,
      images: [image],
    },
  };
}

export default async function PublicProgramPage({ params }: Props) {
  const { monthSlug } = await params;
  const month = await getPublicMonth(monthSlug);
  if (!month) notFound();

  const price = calculatePrice(month);
  const canonical = absoluteUrl(`/programs/${month.slug}`);
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Course",
    "@id": `${canonical}#course`,
    name: month.title,
    description: truncateDescription(month.description, 500),
    url: canonical,
    inLanguage: "ar-EG",
    educationalLevel: yearLabel(month.academicYear),
    provider: {
      "@type": "EducationalOrganization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
    },
    offers: {
      "@type": "Offer",
      url: canonical,
      priceCurrency: "EGP",
      price: (price.finalPrice / 100).toFixed(2),
      availability: "https://schema.org/InStock",
    },
    hasCourseInstance: {
      "@type": "CourseInstance",
      courseMode: "online",
      courseWorkload: `${month.lectures.length} lectures`,
      inLanguage: "ar-EG",
    },
  };

  const breadcrumbData = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "الرئيسية", item: absoluteUrl("/") },
      { "@type": "ListItem", position: 2, name: month.title, item: canonical },
    ],
  };

  return (
    <main className="student-area public-program" dir="rtl">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([structuredData, breadcrumbData]).replace(/</g, "\\u003c"),
        }}
      />
      <header className="student-header">
        <nav className="container public-program-nav">
          <Link className="student-header-brand" href="/">
            <Image src="/almansour-logo.png" alt={SITE_NAME} width={165} height={56} priority />
          </Link>
          <div>
            <Link href="/signin">تسجيل الدخول</Link>
            <Link className="public-program-signup" href="/signup">إنشاء حساب</Link>
          </div>
        </nav>
      </header>

      <section className="month-detail-hero">
        <div className="container">
          <Link href="/">← الرجوع للرئيسية</Link>
          <small>{yearLabel(month.academicYear)} · الشهر {month.monthNumber}</small>
          <h1>{month.title}</h1>
          <p>{month.description}</p>
          <div className="month-price">
            سعر الاشتراك في الشهر:{" "}
            {price.discountActive && <s>{formatEgp(price.originalPrice)} </s>}
            <b>{formatEgp(price.finalPrice)}</b>
          </div>
          <div className="public-program-actions">
            <Link href="/signup">ابدأ واعمل حسابك</Link>
            <a href="https://wa.me/201099602388" target="_blank" rel="noreferrer">
              اسألنا على واتساب
            </a>
          </div>
        </div>
      </section>

      <section className="lecture-catalog container">
        <div className="public-program-intro">
          <span>محتوى الشهر</span>
          <h2>المحاضرات اللي هتدرسها</h2>
          <p>يمكنك الاشتراك في الشهر كاملًا أو اختيار محاضرة منفردة متاحة للشراء.</p>
        </div>
        {month.lectures.map((lecture, index) => {
          const lecturePrice = calculatePrice(lecture);
          return (
            <article key={lecture.id}>
              <span className="lecture-number">{String(index + 1).padStart(2, "0")}</span>
              <div>
                <small>
                  {lecture.durationMinutes ? `${lecture.durationMinutes} دقيقة` : "مدة مرنة"}
                  {lecture.preview ? " · معاينة مجانية" : ""}
                </small>
                <h3>{lecture.title}</h3>
                <p>{lecture.description}</p>
              </div>
              <span className="lecture-locked">
                {lecture.individualPurchaseEnabled
                  ? formatEgp(lecturePrice.finalPrice)
                  : "ضمن الشهر"}
              </span>
            </article>
          );
        })}
        {!month.lectures.length && (
          <div className="student-empty">
            <h2>تفاصيل المحاضرات هتظهر قريبًا</h2>
          </div>
        )}
      </section>
    </main>
  );
}
