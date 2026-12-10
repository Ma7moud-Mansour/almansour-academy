import Link from "next/link";
import BrandLogo from "./brand-logo";

export default function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <Link href="/" className="brand" aria-label="منصة المنصور — الرئيسية">
            <BrandLogo />
          </Link>
          <p>
            كورسات عملية لطلاب الجامعات تساعدك تبني مهارات حقيقية وتتابع تقدمك
            خطوة بخطوة.
          </p>
        </div>
        <div>
          <h4>روابط سريعة</h4>
          <Link href="/courses">الكورسات</Link>
          <Link href="/ambassadors">سفراء المنصور</Link>
          <Link href="/#method">نظام الدراسة</Link>
          <Link href="/#faq">الأسئلة الشائعة</Link>
          <Link href="/terms">شروط الاستخدام</Link>
          <Link href="/privacy">سياسة الخصوصية</Link>
        </div>
        <div>
          <h4>تواصل معنا</h4>
          <a href="tel:01099602388" dir="ltr">
            01099602388
          </a>
          <a
            href="https://wa.me/201099602388"
            target="_blank"
            rel="noopener noreferrer"
          >
            تواصل عبر واتساب
          </a>
        </div>
      </div>
      <div className="copyright container">
        <span>© {year} منصة المنصور — كل الحقوق محفوظة</span>
        <span>تعلم بخطوات واضحة ونتائج قابلة للقياس</span>
      </div>
    </footer>
  );
}
