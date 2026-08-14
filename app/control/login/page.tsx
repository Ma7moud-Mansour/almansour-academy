import { redirect } from "next/navigation";
import Link from "next/link";
import { getAdmin } from "../../admin-auth";
import AdminLoginForm from "./form";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "تسجيل دخول الإدارة | المنصور" } };

export default async function AdminLoginPage() {
  if (await getAdmin()) redirect("/control");
  return <main className="control-login-page" dir="rtl">
    <section className="control-login-shell">
      <aside className="control-login-intro">
        <div className="control-login-brand"><span>م</span><div><b>المنصور</b><small>نظام إدارة المنصة</small></div></div>
        <div className="control-login-copy">
          <span>مساحة إدارية خاصة</span>
          <h1>إدارة واضحة.<br />قرارات أسرع.</h1>
          <p>مركز واحد لمتابعة الكورسات والطلاب والتقييمات وفريق العمل بصلاحيات دقيقة لكل مستخدم.</p>
        </div>
        <div className="control-login-security"><i>✓</i><div><b>اتصال مشفّر وسيشن آمن</b><small>كل محاولة دخول تخضع للتحديد والمراجعة.</small></div></div>
      </aside>
      <section className="control-login-card">
        <Link href="/" className="control-login-back">العودة إلى المنصة ←</Link>
        <div className="control-login-card-head"><span>تسجيل دخول الإدارة</span><h2>مرحبًا بعودتك</h2><p>أدخل بيانات حساب الإدارة للمتابعة.</p></div>
        <AdminLoginForm />
        <small className="control-login-note">هذه الصفحة مخصصة لفريق المنصة فقط، ومحاولات الدخول محمية بتحديد تلقائي للمعدل.</small>
      </section>
    </section>
  </main>;
}
