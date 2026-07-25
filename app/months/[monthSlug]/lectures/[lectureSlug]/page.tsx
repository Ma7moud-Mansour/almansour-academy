import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getStudentLecture } from "../../../../student-content";
import StudentHeader from "../../../../student-header";
import { getStudent } from "../../../../student-session";

export const dynamic = "force-dynamic";

export default async function LecturePage({ params }: { params: Promise<{ monthSlug:string; lectureSlug:string }> }) {
  const student = await getStudent();
  if (!student) redirect("/signin");
  const { monthSlug, lectureSlug } = await params;
  const result = await getStudentLecture(student, monthSlug, lectureSlug);
  if (!result) notFound();
  const { month, lecture, assignments } = result;
  if (!lecture.accessible) return <main className="student-area" dir="rtl"><StudentHeader student={student}/><section className="content-denied"><div><span>🔒</span><h1>المحاضرة غير متاحة لحسابك</h1><p>اشترك في الشهر كاملًا أو اشترِ المحاضرة منفردة لفتح المحتوى.</p><Link href={`/months/${month.slug}`}>الرجوع لتفاصيل الشهر</Link></div></section></main>;
  return <main className="student-area" dir="rtl">
    <StudentHeader student={student}/>
    <section className="lecture-view container"><Link href={`/months/${month.slug}`}>← {month.title}</Link><small>{lecture.preview ? "معاينة مجانية" : "محتوى متاح لحسابك"}</small><h1>{lecture.title}</h1><p>{lecture.description}</p>
      {lecture.videoUrl ? <div className="student-video"><iframe src={lecture.videoUrl} title={lecture.title} allowFullScreen /></div> : <div className="student-video-placeholder">سيتم إضافة فيديو المحاضرة قريبًا</div>}
      {lecture.content && <article className="lecture-content">{lecture.content}</article>}
      {lecture.attachmentUrl && <a className="lecture-attachment" href={lecture.attachmentUrl} target="_blank" rel="noreferrer">تحميل مرفقات المحاضرة</a>}
      <section className="lecture-assignments"><h2>واجبات المحاضرة</h2>{assignments.map(assignment=><article key={assignment.id}><div><b>{assignment.title}</b><p>{assignment.description}</p></div><span>{assignment.durationMinutes ? `${assignment.durationMinutes} دقيقة` : "بدون وقت محدد"} · {assignment.maxAttempts} محاولة</span><Link href={`/months/${month.slug}/lectures/${lecture.slug}/assignments/${assignment.id}`}>ابدأ الواجب</Link></article>)}{!assignments.length&&<p>لا توجد واجبات منشورة لهذه المحاضرة حاليًا.</p>}</section>
    </section>
  </main>;
}
