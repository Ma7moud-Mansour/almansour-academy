import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { calculatePrice, formatEgp } from "../../pricing";
import { getStudentMonth } from "../../student-content";
import StudentHeader from "../../student-header";
import { getStudent } from "../../student-session";

export const dynamic = "force-dynamic";

export default async function MonthPage({ params }: { params: Promise<{ monthSlug: string }> }) {
  const student = await getStudent();
  if (!student) redirect("/signin");
  const { monthSlug } = await params;
  const month = await getStudentMonth(student, monthSlug);
  if (!month) notFound();
  const value = calculatePrice(month);
  return <main className="student-area" dir="rtl">
    <StudentHeader student={student}/>
    <section className="month-detail-hero"><div className="container"><Link href="/dashboard">← الرجوع لمحتواي</Link><small>الشهر {month.monthNumber}</small><h1>{month.title}</h1><p>{month.description}</p><div className="month-price">{month.owned ? "الشهر متاح لك بالكامل" : <>سعر الشهر: <b>{formatEgp(value.finalPrice)}</b></>}</div></div></section>
    <section className="lecture-catalog container"><h2>محاضرات الشهر</h2>{month.lectures.map((lecture,index) => <article key={lecture.id}>
      <span className="lecture-number">{String(index+1).padStart(2,"0")}</span>
      <div><small>{lecture.durationMinutes} دقيقة</small><h3>{lecture.title}</h3><p>{lecture.description}</p></div>
      {lecture.accessible ? <Link href={`/months/${month.slug}/lectures/${lecture.slug}`}>{lecture.preview ? "معاينة مجانية" : "فتح المحاضرة"}</Link> : <span className="lecture-locked">مقفولة · {formatEgp(calculatePrice(lecture).finalPrice)}</span>}
    </article>)}
      <section className="month-quizzes"><h2>كويزات الشهر</h2>{month.owned ? month.quizzes.map(quiz=><article key={quiz.id}><div><b>{quiz.title}</b><p>{quiz.description}</p></div><span>{quiz.durationMinutes ? `${quiz.durationMinutes} دقيقة` : "بدون وقت محدد"} · {quiz.maxAttempts} محاولة</span><Link href={`/months/${month.slug}/quizzes/${quiz.id}`}>ابدأ الكويز</Link></article>) : <p>كويزات الشهر متاحة للمشتركين في الشهر كاملًا.</p>}{month.owned&&!month.quizzes.length&&<p>لا توجد كويزات منشورة حاليًا.</p>}</section>
    </section>
  </main>;
}
