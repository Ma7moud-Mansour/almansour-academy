import Link from "next/link";
import { redirect } from "next/navigation";
import { calculatePrice, formatEgp } from "../pricing";
import { getStudentCatalog } from "../student-content";
import StudentHeader from "../student-header";
import { getStudent } from "../student-session";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const student = await getStudent();
  if (!student) redirect("/signin");
  const months = await getStudentCatalog(student);
  return <main className="student-area" dir="rtl">
    <StudentHeader student={student}/>
    <section className="student-hero container"><span>حساب الطالب</span><h1>محتواك الدراسي</h1><p>الشهور والمحاضرات الخاصة بـ{student.academicYear === "first" ? " أولى ثانوي" : " تانية ثانوي"}.</p></section>
    <section className="student-month-grid container">{months.map(month => {
      const available = month.lectures.filter(lecture => lecture.accessible).length;
      const value = calculatePrice(month);
      return <article className="student-month-card" key={month.id}>
        <div className={month.owned ? "student-access-badge owned" : "student-access-badge"}>{month.owned ? "مشترك في الشهر" : available ? `${available} محاضرة متاحة` : "غير مشترك"}</div>
        <small>الشهر {month.monthNumber}</small><h2>{month.title}</h2><p>{month.description}</p>
        <div className="student-card-meta"><span>{month.lectures.length} محاضرة</span><b>{value.discountActive ? formatEgp(value.finalPrice) : formatEgp(value.originalPrice)}</b></div>
        <Link href={`/months/${month.slug}`}>{month.owned || available ? "عرض المحتوى" : "عرض التفاصيل"}</Link>
      </article>;
    })}{!months.length && <div className="student-empty"><h2>لا توجد شهور منشورة لسنّتك حاليًا</h2><p>المحتوى الجديد هيظهر هنا بمجرد نشره.</p></div>}</section>
  </main>;
}
