import type { Metadata } from "next";
import LegalPage, { type LegalSearchParams } from "../legal-page";

export const metadata: Metadata = { title: "شروط الاستخدام", description: "شروط استخدام منصة المنصور لتعليم البرمجة والذكاء الاصطناعي.", alternates: { canonical: "/terms" } };

export default async function TermsPage({ searchParams }: { searchParams: LegalSearchParams }) {
  const { from } = await searchParams;
  return (
    <LegalPage title="شروط الاستخدام" from={from}>
      <h2>استخدام المنصة</h2>
      <p>المنصة مخصصة للتعلم الشخصي للطالب المسجل. يجب تقديم بيانات صحيحة والحفاظ على سرية بيانات الدخول وعدم مشاركة الحساب مع أي شخص آخر.</p>
      <h2>المحتوى والاشتراكات</h2>
      <p>إتاحة المحتوى مرتبطة بالكورسات الممنوحة لحساب الطالب. لا يجوز نسخ المحتوى أو إعادة نشره أو مشاركة روابطه أو تسجيله أو استخدامه تجاريًا دون إذن كتابي.</p>
      <h2>الواجبات والاختبارات</h2>
      <p>يلتزم الطالب بعدد المحاولات والوقت المحدد لكل تقييم. أي محاولة للتحايل أو استخدام حساب طالب آخر قد تؤدي إلى تعليق الحساب.</p>
      <h2>تعليق الحساب</h2>
      <p>يحق للإدارة تعليق الحساب عند إساءة الاستخدام أو مشاركة الحساب أو الإضرار بالمنصة، مع مراجعة الحالة عند التواصل مع الإدارة.</p>
    </LegalPage>
  );
}
