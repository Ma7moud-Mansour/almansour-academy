import { desc,eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "../../db";
import { lectureAssignmentAttempts,lectureAssignments,monthQuizAttempts,monthQuizzes } from "../../db/schema";
import StudentHeader from "../student-header";
import { getStudent } from "../student-session";
export const dynamic="force-dynamic";
export default async function ResultsPage(){
  const student=await getStudent();if(!student)redirect("/signin");const db=getDb();
  const [assignmentAttempts,quizAttempts]=await Promise.all([
    db.select({id:lectureAssignmentAttempts.id,title:lectureAssignments.title,attemptNumber:lectureAssignmentAttempts.attemptNumber,status:lectureAssignmentAttempts.status,score:lectureAssignmentAttempts.score,maxScore:lectureAssignmentAttempts.maxScore,percentage:lectureAssignmentAttempts.percentage,passed:lectureAssignmentAttempts.passed,submittedAt:lectureAssignmentAttempts.submittedAt}).from(lectureAssignmentAttempts).innerJoin(lectureAssignments,eq(lectureAssignmentAttempts.assignmentId,lectureAssignments.id)).where(eq(lectureAssignmentAttempts.studentId,student.id)).orderBy(desc(lectureAssignmentAttempts.startedAt)),
    db.select({id:monthQuizAttempts.id,title:monthQuizzes.title,attemptNumber:monthQuizAttempts.attemptNumber,status:monthQuizAttempts.status,score:monthQuizAttempts.score,maxScore:monthQuizAttempts.maxScore,percentage:monthQuizAttempts.percentage,passed:monthQuizAttempts.passed,submittedAt:monthQuizAttempts.submittedAt}).from(monthQuizAttempts).innerJoin(monthQuizzes,eq(monthQuizAttempts.quizId,monthQuizzes.id)).where(eq(monthQuizAttempts.studentId,student.id)).orderBy(desc(monthQuizAttempts.startedAt)),
  ]);
  const items=[...assignmentAttempts.map(item=>({...item,kind:"واجب"})),...quizAttempts.map(item=>({...item,kind:"كويز"}))].sort((a,b)=>(b.submittedAt?.getTime()??0)-(a.submittedAt?.getTime()??0));
  return <main className="student-area" dir="rtl"><StudentHeader student={student}/><section className="results-page container"><span>متابعة المستوى</span><h1>نتائجي ومحاولاتي</h1><div className="results-grid">{items.map(item=><article key={`${item.kind}-${item.id}`}><header><small>{item.kind} · المحاولة {item.attemptNumber}</small><ResultStatus item={item}/></header><h2>{item.title}</h2><b>{item.status==="graded"?`${item.score} / ${item.maxScore}`:item.status==="submitted"?"بانتظار التصحيح":item.status==="expired"?"انتهى الوقت":"محاولة جارية"}</b>{item.percentage!==null&&<div><i style={{width:`${Math.min(100,item.percentage)}%`}}/><span>{Math.round(item.percentage)}%</span></div>}</article>)}{!items.length&&<div className="student-empty"><h2>لا توجد نتائج حتى الآن</h2><p>ابدأ أول واجب أو كويز وهتظهر النتيجة هنا.</p></div>}</div></section></main>
}
function ResultStatus({item}:{item:{status:string;passed:boolean|null}}){return <span className={item.passed?"passed":item.status==="submitted"||item.status==="in_progress"?"pending":"failed"}>{item.status==="graded"?(item.passed?"ناجح":"غير ناجح"):item.status==="submitted"?"قيد التصحيح":item.status==="expired"?"منتهية":"جارية"}</span>}
