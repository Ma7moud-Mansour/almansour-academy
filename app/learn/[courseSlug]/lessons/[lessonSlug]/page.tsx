import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import LessonCompleteButton from "../../../../lesson-complete-button";
import { getStudentLesson } from "../../../../student-content";
import StudentHeader from "../../../../student-header";
import { getStudent } from "../../../../student-session";

export const dynamic = "force-dynamic";

export default async function LessonPage({params}:{params:Promise<{courseSlug:string;lessonSlug:string}>}){
  const student=await getStudent();if(!student)redirect("/signin");
  const {courseSlug,lessonSlug}=await params,result=await getStudentLesson(student,courseSlug,lessonSlug);if(!result)notFound();
  const {course,module,lesson,assignments,quizzes}=result;
  if(!lesson.accessible)return <main className="student-area" dir="rtl"><StudentHeader student={student}/><section className="content-denied"><div><span>🔒</span><h1>المحاضرة غير متاحة لحسابك</h1><p>اشترك في الكورس لفتح هذه المحاضرة وباقي المحتوى.</p><Link href={`/courses/${course.slug}`}>عرض تفاصيل الكورس</Link></div></section></main>;
  return <main className="student-area" dir="rtl"><StudentHeader student={student}/><section className="lecture-view container">
    <Link href={`/learn/${course.slug}`}>← {course.title}</Link><small>{module.title} · {lesson.preview&&!course.enrolled?"معاينة مجانية":"محتوى متاح لحسابك"}</small><h1>{lesson.title}</h1><p>{lesson.description}</p>
    {lesson.type==="video"&&lesson.videoUrl?<div className="student-video"><iframe src={lesson.videoUrl} title={lesson.title} allow="accelerometer; autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/></div>:lesson.type==="video"?<div className="student-video-placeholder">سيتم إضافة فيديو المحاضرة قريبًا</div>:null}
    {lesson.type==="live"&&lesson.videoUrl&&<a className="lecture-attachment" href={lesson.videoUrl} target="_blank" rel="noopener noreferrer">الدخول إلى البث المباشر</a>}
    {lesson.content&&<article className="lecture-content">{lesson.content}</article>}
    {lesson.attachmentUrl&&<a className="lecture-attachment" href={lesson.attachmentUrl} target="_blank" rel="noopener noreferrer">تحميل مرفقات المحاضرة</a>}
    {course.enrolled&&<LessonCompleteButton lessonId={lesson.id} initialCompleted={lesson.completed}/>}
    {course.enrolled&&<section className="lecture-assignments"><h2>تقييمات المحاضرة</h2>{assignments.map(item=><AssessmentRow key={`a-${item.id}`} title={`واجب: ${item.title}`} description={item.description} meta={`${item.durationMinutes?`${item.durationMinutes} دقيقة`:"بدون وقت محدد"} · ${item.maxAttempts} محاولة`} href={`/learn/${course.slug}/assignments/${item.id}`}/>)}{quizzes.map(item=><AssessmentRow key={`q-${item.id}`} title={`اختبار: ${item.title}`} description={item.description} meta={`${item.durationMinutes?`${item.durationMinutes} دقيقة`:"بدون وقت محدد"} · ${item.maxAttempts} محاولة`} href={`/learn/${course.slug}/quizzes/${item.id}`}/>)}{!assignments.length&&!quizzes.length&&<p>لا توجد تقييمات منشورة لهذه المحاضرة حاليًا.</p>}</section>}
  </section></main>;
}

function AssessmentRow({title,description,meta,href}:{title:string;description:string;meta:string;href:string}){return <article><div><b>{title}</b><p>{description}</p></div><span>{meta}</span><Link href={href}>ابدأ الآن</Link></article>;}
