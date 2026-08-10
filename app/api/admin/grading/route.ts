import { and, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import {
  assignmentAnswers, assignmentAttempts, assignmentQuestions, assignments,
  quizAnswers, quizAttempts, quizQuestions, quizzes, students,
} from "../../../../db/schema";
import { requireApiAdmin } from "../../../admin-auth";
import { canManageCourse, instructorCourseIds } from "../../../admin-course-access";
import { writeAudit } from "../../../audit";
export const dynamic="force-dynamic";

export async function GET(){
  const auth=await requireApiAdmin(["super_admin","admin","instructor"]);if(auth instanceof Response)return auth;const db=getDb();
  const [assignmentRows,quizRows]=await Promise.all([
    db.select({courseId:assignments.courseId,attemptId:assignmentAttempts.id,studentName:students.fullName,assessmentTitle:assignments.title,answerId:assignmentAnswers.id,question:assignmentQuestions.question,textAnswer:assignmentAnswers.textAnswer,points:assignmentQuestions.points})
      .from(assignmentAttempts).innerJoin(students,eq(assignmentAttempts.studentId,students.id)).innerJoin(assignments,eq(assignmentAttempts.assignmentId,assignments.id)).innerJoin(assignmentAnswers,eq(assignmentAnswers.attemptId,assignmentAttempts.id)).innerJoin(assignmentQuestions,eq(assignmentAnswers.questionId,assignmentQuestions.id))
      .where(and(eq(assignmentAttempts.status,"submitted"),eq(assignmentQuestions.type,"short_answer"))),
    db.select({courseId:quizzes.courseId,attemptId:quizAttempts.id,studentName:students.fullName,assessmentTitle:quizzes.title,answerId:quizAnswers.id,question:quizQuestions.question,textAnswer:quizAnswers.textAnswer,points:quizQuestions.points})
      .from(quizAttempts).innerJoin(students,eq(quizAttempts.studentId,students.id)).innerJoin(quizzes,eq(quizAttempts.quizId,quizzes.id)).innerJoin(quizAnswers,eq(quizAnswers.attemptId,quizAttempts.id)).innerJoin(quizQuestions,eq(quizAnswers.questionId,quizQuestions.id))
      .where(and(eq(quizAttempts.status,"submitted"),eq(quizQuestions.type,"short_answer"))),
  ]);
  const courseIds=await instructorCourseIds(auth),visibleAssignments=courseIds?assignmentRows.filter(row=>courseIds.includes(row.courseId)):assignmentRows,visibleQuizzes=courseIds?quizRows.filter(row=>courseIds.includes(row.courseId)):quizRows;
  return Response.json({items:[...visibleAssignments.map(row=>({kind:"assignment" as const,...row})),...visibleQuizzes.map(row=>({kind:"quiz" as const,...row}))]});
}
export async function PUT(request:Request){
  const auth=await requireApiAdmin(["super_admin","admin","instructor"]);if(auth instanceof Response)return auth;
  try{
    const body=await request.json() as {kind?:string;answerId?:number;awardedPoints?:number};const answerId=Number(body.answerId),awarded=Number(body.awardedPoints);
    if(!Number.isInteger(answerId)||answerId<1||!Number.isFinite(awarded)||awarded<0)return invalid();
    const db=getDb();
    if(body.kind==="assignment"){
      const [row]=await db.select({attemptId:assignmentAnswers.attemptId,points:assignmentQuestions.points,courseId:assignments.courseId}).from(assignmentAnswers).innerJoin(assignmentQuestions,eq(assignmentAnswers.questionId,assignmentQuestions.id)).innerJoin(assignmentAttempts,eq(assignmentAnswers.attemptId,assignmentAttempts.id)).innerJoin(assignments,eq(assignmentAttempts.assignmentId,assignments.id)).where(eq(assignmentAnswers.id,answerId)).limit(1);if(!row||awarded>row.points)return invalid();if(!await canManageCourse(auth,row.courseId))return forbidden();
      await db.update(assignmentAnswers).set({awardedPoints:awarded,correct:awarded===row.points}).where(eq(assignmentAnswers.id,answerId));await finalizeAssignment(row.attemptId);await writeAudit(auth.id,"grade","assignment_answer",answerId,{attemptId:row.attemptId,awardedPoints:awarded});return Response.json({ok:true});
    }
    if(body.kind==="quiz"){
      const [row]=await db.select({attemptId:quizAnswers.attemptId,points:quizQuestions.points,courseId:quizzes.courseId}).from(quizAnswers).innerJoin(quizQuestions,eq(quizAnswers.questionId,quizQuestions.id)).innerJoin(quizAttempts,eq(quizAnswers.attemptId,quizAttempts.id)).innerJoin(quizzes,eq(quizAttempts.quizId,quizzes.id)).where(eq(quizAnswers.id,answerId)).limit(1);if(!row||awarded>row.points)return invalid();if(!await canManageCourse(auth,row.courseId))return forbidden();
      await db.update(quizAnswers).set({awardedPoints:awarded,correct:awarded===row.points}).where(eq(quizAnswers.id,answerId));await finalizeQuiz(row.attemptId);await writeAudit(auth.id,"grade","quiz_answer",answerId,{attemptId:row.attemptId,awardedPoints:awarded});return Response.json({ok:true});
    }
    return invalid();
  }catch(cause){console.error("Admin grading failed",cause);return Response.json({error:"تعذر حفظ التصحيح"},{status:500});}
}
async function finalizeAssignment(attemptId:number){const db=getDb();const [attempt]=await db.select().from(assignmentAttempts).where(eq(assignmentAttempts.id,attemptId)).limit(1);if(!attempt)return;const answers=await db.select({points:assignmentAnswers.awardedPoints}).from(assignmentAnswers).where(eq(assignmentAnswers.attemptId,attemptId));if(answers.some(answer=>answer.points===null))return;const score=answers.reduce((sum,answer)=>sum+(answer.points??0),0),percentage=attempt.maxScore?score/attempt.maxScore*100:0;const [assessment]=await db.select({passingScore:assignments.passingScore}).from(assignments).where(eq(assignments.id,attempt.assignmentId)).limit(1);await db.update(assignmentAttempts).set({status:"graded",score,percentage,passed:percentage>=(assessment?.passingScore??50),gradedAt:new Date()}).where(eq(assignmentAttempts.id,attemptId));}
async function finalizeQuiz(attemptId:number){const db=getDb();const [attempt]=await db.select().from(quizAttempts).where(eq(quizAttempts.id,attemptId)).limit(1);if(!attempt)return;const answers=await db.select({points:quizAnswers.awardedPoints}).from(quizAnswers).where(eq(quizAnswers.attemptId,attemptId));if(answers.some(answer=>answer.points===null))return;const score=answers.reduce((sum,answer)=>sum+(answer.points??0),0),percentage=attempt.maxScore?score/attempt.maxScore*100:0;const [quiz]=await db.select({passingScore:quizzes.passingScore}).from(quizzes).where(eq(quizzes.id,attempt.quizId)).limit(1);await db.update(quizAttempts).set({status:"graded",score,percentage,passed:percentage>=(quiz?.passingScore??50),gradedAt:new Date()}).where(eq(quizAttempts.id,attemptId));}
function invalid(){return Response.json({error:"بيانات التصحيح غير صحيحة"},{status:400});}
function forbidden(){return Response.json({error:"لا يمكنك تصحيح إجابة تابعة لكورس غير مسند إليك"},{status:403});}
