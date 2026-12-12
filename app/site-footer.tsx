import Link from "next/link";
import BrandLogo from "./brand-logo";

export default function SiteFooter({ en = false }: { en?: boolean }) {
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <Link href="/" className="brand" aria-label="منصة المنصور — الرئيسية">
            <BrandLogo />
          </Link>
          <p>
            {en
              ? "Practical university courses to develop your skills and track your progress."
              : "كورسات عملية لطلاب الجامعات تساعدك تبني مهارات حقيقية وتتابع تقدمك خطوة بخطوة."}
          </p>
        </div>
        <div>
          <h4>{en ? "Quick links" : "روابط سريعة"}</h4>
          <Link href="/courses">{en ? "Courses" : "الكورسات"}</Link>
          <Link href={en ? "/instructors?lang=en" : "/instructors"}>
            {en ? "Instructors" : "محاضرونا"}
          </Link>
          <Link href="/ambassadors">
            {en ? "Ambassadors" : "سفراء المنصور"}
          </Link>
          <Link href="/#method">{en ? "How it works" : "نظام الدراسة"}</Link>
          <Link href="/#faq">{en ? "FAQ" : "الأسئلة الشائعة"}</Link>
          <Link href="/terms">{en ? "Terms" : "شروط الاستخدام"}</Link>
          <Link href="/privacy">{en ? "Privacy" : "سياسة الخصوصية"}</Link>
        </div>
        <div>
          <h4>{en ? "Contact" : "تواصل معنا"}</h4>
          <a href="tel:01099602388" dir="ltr">
            01099602388
          </a>
          <a
            href="https://wa.me/201099602388"
            target="_blank"
            rel="noopener noreferrer"
          >
            {en ? "WhatsApp" : "تواصل عبر واتساب"}
          </a>
        </div>
      </div>
      <div className="copyright container">
        <span>
          © {year}{" "}
          {en
            ? "El Mansour Academy — All rights reserved"
            : "منصة المنصور — كل الحقوق محفوظة"}
        </span>
        <span>
          {en
            ? "Learn step by step and track your progress"
            : "تعلم بخطوات واضحة ونتائج قابلة للقياس"}
        </span>
      </div>
    </footer>
  );
}
