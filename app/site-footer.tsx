import Link from "next/link";
import Brand from "./brand";
import { whatsappBookingLink } from "./cohort";
import { CONTACT_PHONE } from "./seo";

export default function SiteFooter() {
  return (
    <footer>
      <div className="container footer-grid">
        <div className="footer-brand">
          <Brand reversed />
          <p>كورسات عملية لطلاب الجامعات تساعدك تبني مهارات حقيقية وتتابع تقدمك خطوة بخطوة.</p>
        </div>
        <div>
          <h4>روابط سريعة</h4>
          <Link href="/courses">الكورسات</Link>
          <Link href="/#method">نظام الدراسة</Link>
          <Link href="/#faq">الأسئلة الشائعة</Link>
          <Link href="/terms">شروط الاستخدام</Link>
          <Link href="/privacy">سياسة الخصوصية</Link>
        </div>
        <div>
          <h4>تواصل معنا</h4>
          <a href={`tel:${CONTACT_PHONE}`}><bdi>01099602388</bdi></a>
          <a href={whatsappBookingLink()} target="_blank" rel="noopener noreferrer">واتساب</a>
        </div>
      </div>
      <div className="copyright container">© 2026 منصة المنصور — كل الحقوق محفوظة</div>
    </footer>
  );
}
