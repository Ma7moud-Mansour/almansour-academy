import Link from "next/link";
import { redirect } from "next/navigation";
import { calculatePrice, formatEgp } from "../pricing";
import { getStudentAnnouncements, getStudentCatalog } from "../student-content";
import StudentHeader from "../student-header";
import { getStudent } from "../student-session";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const student = await getStudent();
  if (!student) redirect("/signin");
  const [catalog,announcements] = await Promise.all([getStudentCatalog(student),getStudentAnnouncements(student)]);
  const enrolled = catalog.filter((course) => course.enrolled);
  const academicDetails = [student.faculty, student.studyYear && `الفرقة ${student.studyYear}`, student.university].filter(Boolean);
  return <main className="student-area" dir="rtl">
    <StudentHeader student={student}/>
    <section className="student-hero container"><span>حساب الطالب</span><h1>كورساتي</h1>{academicDetails.length > 0 && <p>{academicDetails.join(" · ")}</p>}</section>
    {announcements.length>0&&<section className="dashboard-announcements container"><h2>آخر الإعلانات</h2><div>{announcements.map(item=><article key={item.id}><small>{item.courseTitle||"إعلان عام"}</small><h3>{item.title}</h3><p>{item.body}</p></article>)}</div></section>}
    <section className="student-month-grid container">{enrolled.map(course => {
      const value = calculatePrice(course);
      return <article className="student-month-card" key={course.id}>
        <div className="student-access-badge owned">مشترك في الكورس</div>
        <small>{course.level}</small><h2>{course.title}</h2><p>{course.description}</p>
        <div className="student-card-meta"><span>{course.lessonCount} محاضرة · أنجزت {course.progressPercent}%</span><b>{formatEgp(value.finalPrice)}</b></div>
        <div className="course-progress" aria-label={`نسبة الإنجاز ${course.progressPercent}%`}><span style={{width:`${course.progressPercent}%`}}/></div>
        <Link href={`/learn/${course.slug}`}>متابعة التعلم</Link>
      </article>;
    })}{!enrolled.length && <div className="student-empty"><h2>لم تشترك في أي كورس بعد</h2><p>تصفح الكورسات واختار الكورس المناسب لك.</p><Link href="/courses">تصفح الكورسات</Link></div>}</section>
  </main>;
}
