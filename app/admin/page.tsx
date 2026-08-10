import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdmin } from "../admin-auth";
import AdminPanel from "./panel";
import StudentsPanel from "./students-panel";
import CoursesPanel from "./courses-panel";
import AssignmentsPanel from "./assignments-panel";
import QuizzesPanel from "./quizzes-panel";
import GradingPanel from "./grading-panel";
import AuditPanel from "./audit-panel";
import AdminsPanel from "./admins-panel";
import AnnouncementsPanel from "./announcements-panel";
import ReviewsPanel from "./reviews-panel";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  const managesStudents=admin.role==="super_admin"||admin.role==="admin";
  const grades=managesStudents||admin.role==="instructor";
  const managesPublicContent=managesStudents||admin.role==="content_editor";

  return (
    <main className="admin-page" dir="rtl">
      <aside className="admin-sidebar">
        <Link href="/" className="admin-logo"><span>م</span><div><b>المنصور</b><small>لوحة الإدارة</small></div></Link>
        <nav>{managesStudents&&<a href="#students">الطلاب</a>}<a href="#courses-admin">الكورسات والمحاضرات</a><a href="#assignments">الواجبات</a><a href="#quizzes">الاختبارات</a>{grades&&<a href="#grading">التصحيح</a>}<a href="#announcements">الإعلانات</a>{managesPublicContent&&<><a href="#course-reviews">تقييمات الكورسات</a><a href="#testimonials">آراء الصفحة الرئيسية</a><a href="#faqs">الأسئلة الشائعة</a></>}{admin.role==="super_admin"&&<a href="#admins">حسابات الإدارة</a>}{managesStudents&&<a href="#audit">سجل العمليات</a>}</nav>
        <div className="admin-user"><b>{admin.fullName}</b><small>{admin.email} · {admin.role}</small><form action="/api/admin/signout" method="post"><button type="submit">تسجيل الخروج</button></form></div>
      </aside>
      <section className="admin-content">
        <header><div><span>إدارة المنصة</span><h1>كل المحتوى من مكان واحد</h1></div><Link href="/">مشاهدة الموقع ←</Link></header>
        {managesStudents&&<StudentsPanel />}
        <CoursesPanel role={admin.role} />
        <AssignmentsPanel />
        <QuizzesPanel />
        {grades&&<GradingPanel />}
        <AnnouncementsPanel role={admin.role} />
        {managesPublicContent&&<ReviewsPanel />}
        {managesPublicContent&&<AdminPanel />}
        {admin.role==="super_admin"&&<AdminsPanel />}
        {managesStudents&&<AuditPanel />}
      </section>
    </main>
  );
}
