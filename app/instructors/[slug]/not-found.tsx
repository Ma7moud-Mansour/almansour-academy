import Link from "next/link";
import SiteFooter from "../../site-footer";
import SiteHeader from "../../site-header";

export default function MissingInstructor() {
  return (
    <main dir="rtl">
      <SiteHeader student={null} />
      <section className="status-page">
        <span>404</span>
        <h1>الملف غير متاح حاليًا</h1>
        <p>قد يكون الرابط تغيّر أو لم يعد الملف منشورًا.</p>
        <div>
          <Link href="/instructors">العودة إلى دليل المحاضرين</Link>
          <Link href="/">الرجوع للرئيسية</Link>
        </div>
        <p lang="en" dir="ltr">
          Profile unavailable ·{" "}
          <Link href="/instructors?lang=en">Browse instructors</Link>
        </p>
      </section>
      <SiteFooter />
    </main>
  );
}
