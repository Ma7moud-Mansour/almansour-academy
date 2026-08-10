import { desc,eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "../../db";
import { assignmentAttempts,assignments,quizAttempts,quizzes } from "../../db/schema";
import StudentHeader from "../student-header";
import { getStudent } from "../student-session";
export const dynamic="force-dynamic";
export default async function ResultsPage(){
  const student=await getStudent();if(!student)redirect("/signin");const db=getDb();
  const [assignmentRows,quizRows]=await Promise.all([
    db.select({id:assignmentAttempts.id,title:assignments.title,attemptNumber:assignmentAttempts.attemptNumber,status:assignmentAttempts.status,score:assignmentAttempts.score,maxScore:assignmentAttempts.maxScore,percentage:assignmentAttempts.percentage,passed:assignmentAttempts.passed,submittedAt:assignmentAttempts.submittedAt}).from(assignmentAttempts).innerJoin(assignments,eq(assignmentAttempts.assignmentId,assignments.id)).where(eq(assignmentAttempts.studentId,student.id)).orderBy(desc(assignmentAttempts.startedAt)),
    db.select({id:quizAttempts.id,title:quizzes.title,attemptNumber:quizAttempts.attemptNumber,status:quizAttempts.status,score:quizAttempts.score,maxScore:quizAttempts.maxScore,percentage:quizAttempts.percentage,passed:quizAttempts.passed,submittedAt:quizAttempts.submittedAt}).from(quizAttempts).innerJoin(quizzes,eq(quizAttempts.quizId,quizzes.id)).where(eq(quizAttempts.studentId,student.id)).orderBy(desc(quizAttempts.startedAt)),
  ]);
  const items=[...assignmentRows.map(item=>({...item,kind:"واجب"})),...quizRows.map(item=>({...item,kind:"اختبار"}))].sort((a,b)=>(b.submittedAt?.getTime()??0)-(a.submittedAt?.getTime()??0));
  return <main className="student-area" dir="rtl"><StudentHeader student={student}/><section className="results-page container"><span>متابعة المستوى</span><h1>نتائجي ومحاولاتي</h1><div className="results-grid">{items.map(item=><article key={`${item.kind}-${item.id}`}><header><small>{item.kind} · المحاولة {item.attemptNumber}</small><ResultStatus item={item}/></header><h2>{item.title}</h2><b>{item.status==="graded"?`${item.score} / ${item.maxScore}`:item.status==="submitted"?"بانتظار التصحيح":item.status==="expired"?"انتهى الوقت":"محاولة جارية"}</b>{item.percentage!==null&&<div><i style={{width:`${Math.min(100,item.percentage)}%`}}/><span>{Math.round(item.percentage)}%</span></div>}</article>)}{!items.length&&<div className="student-empty"><h2>لا توجد نتائج حتى الآن</h2><p>ابدأ أول واجب أو اختبار وهتظهر النتيجة هنا.</p></div>}</div></section></main>
}
function ResultStatus({item}:{item:{status:string;passed:boolean|null}}){return <span className={item.passed?"passed":item.status==="submitted"||item.status==="in_progress"?"pending":"failed"}>{item.status==="graded"?(item.passed?"ناجح":"غير ناجح"):item.status==="submitted"?"قيد التصحيح":item.status==="expired"?"منتهية":"جارية"}</span>}
