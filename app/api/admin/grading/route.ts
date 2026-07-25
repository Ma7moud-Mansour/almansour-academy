import { and, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import {
  lectureAssignmentAnswers, lectureAssignmentAttempts, lectureAssignmentQuestions, lectureAssignments,
  monthQuizAnswers, monthQuizAttempts, monthQuizQuestions, monthQuizzes, students,
} from "../../../../db/schema";
import { requireApiAdmin } from "../../../admin-auth";
import { writeAudit } from "../../../audit";
export const dynamic="force-dynamic";

export async function GET(){
  const auth=await requireApiAdmin(["super_admin","admin","instructor"]);if(auth instanceof Response)return auth;const db=getDb();
  const [assignmentRows,quizRows]=await Promise.all([
    db.select({attemptId:lectureAssignmentAttempts.id,studentName:students.fullName,assessmentTitle:lectureAssignments.title,answerId:lectureAssignmentAnswers.id,question:lectureAssignmentQuestions.question,textAnswer:lectureAssignmentAnswers.textAnswer,points:lectureAssignmentQuestions.points})
      .from(lectureAssignmentAttempts).innerJoin(students,eq(lectureAssignmentAttempts.studentId,students.id)).innerJoin(lectureAssignments,eq(lectureAssignmentAttempts.assignmentId,lectureAssignments.id)).innerJoin(lectureAssignmentAnswers,eq(lectureAssignmentAnswers.attemptId,lectureAssignmentAttempts.id)).innerJoin(lectureAssignmentQuestions,eq(lectureAssignmentAnswers.questionId,lectureAssignmentQuestions.id))
      .where(and(eq(lectureAssignmentAttempts.status,"submitted"),eq(lectureAssignmentQuestions.type,"short_answer"))),
    db.select({attemptId:monthQuizAttempts.id,studentName:students.fullName,assessmentTitle:monthQuizzes.title,answerId:monthQuizAnswers.id,question:monthQuizQuestions.question,textAnswer:monthQuizAnswers.textAnswer,points:monthQuizQuestions.points})
      .from(monthQuizAttempts).innerJoin(students,eq(monthQuizAttempts.studentId,students.id)).innerJoin(monthQuizzes,eq(monthQuizAttempts.quizId,monthQuizzes.id)).innerJoin(monthQuizAnswers,eq(monthQuizAnswers.attemptId,monthQuizAttempts.id)).innerJoin(monthQuizQuestions,eq(monthQuizAnswers.questionId,monthQuizQuestions.id))
      .where(and(eq(monthQuizAttempts.status,"submitted"),eq(monthQuizQuestions.type,"short_answer"))),
  ]);
  return Response.json({items:[...assignmentRows.map(row=>({kind:"assignment" as const,...row})),...quizRows.map(row=>({kind:"quiz" as const,...row}))]});
}
export async function PUT(request:Request){
  const auth=await requireApiAdmin(["super_admin","admin","instructor"]);if(auth instanceof Response)return auth;
  try{
    const body=await request.json() as {kind?:string;answerId?:number;awardedPoints?:number};const answerId=Number(body.answerId),awarded=Number(body.awardedPoints);
    if(!Number.isInteger(answerId)||answerId<1||!Number.isFinite(awarded)||awarded<0)return invalid();
    const db=getDb();
    if(body.kind==="assignment"){
      const [row]=await db.select({attemptId:lectureAssignmentAnswers.attemptId,points:lectureAssignmentQuestions.points}).from(lectureAssignmentAnswers).innerJoin(lectureAssignmentQuestions,eq(lectureAssignmentAnswers.questionId,lectureAssignmentQuestions.id)).where(eq(lectureAssignmentAnswers.id,answerId)).limit(1);if(!row||awarded>row.points)return invalid();
      await db.update(lectureAssignmentAnswers).set({awardedPoints:awarded,correct:awarded===row.points}).where(eq(lectureAssignmentAnswers.id,answerId));await finalizeAssignment(row.attemptId);await writeAudit(auth.id,"grade","assignment_answer",answerId,{attemptId:row.attemptId,awardedPoints:awarded});return Response.json({ok:true});
    }
    if(body.kind==="quiz"){
      const [row]=await db.select({attemptId:monthQuizAnswers.attemptId,points:monthQuizQuestions.points}).from(monthQuizAnswers).innerJoin(monthQuizQuestions,eq(monthQuizAnswers.questionId,monthQuizQuestions.id)).where(eq(monthQuizAnswers.id,answerId)).limit(1);if(!row||awarded>row.points)return invalid();
      await db.update(monthQuizAnswers).set({awardedPoints:awarded,correct:awarded===row.points}).where(eq(monthQuizAnswers.id,answerId));await finalizeQuiz(row.attemptId);await writeAudit(auth.id,"grade","quiz_answer",answerId,{attemptId:row.attemptId,awardedPoints:awarded});return Response.json({ok:true});
    }
    return invalid();
  }catch(cause){console.error("Admin grading failed",cause);return Response.json({error:"تعذر حفظ التصحيح"},{status:500});}
}
async function finalizeAssignment(attemptId:number){const db=getDb();const [attempt]=await db.select().from(lectureAssignmentAttempts).where(eq(lectureAssignmentAttempts.id,attemptId)).limit(1);if(!attempt)return;const answers=await db.select({points:lectureAssignmentAnswers.awardedPoints}).from(lectureAssignmentAnswers).where(eq(lectureAssignmentAnswers.attemptId,attemptId));if(answers.some(answer=>answer.points===null))return;const score=answers.reduce((sum,answer)=>sum+(answer.points??0),0),percentage=attempt.maxScore?score/attempt.maxScore*100:0;const [assessment]=await db.select({passingScore:lectureAssignments.passingScore}).from(lectureAssignments).where(eq(lectureAssignments.id,attempt.assignmentId)).limit(1);await db.update(lectureAssignmentAttempts).set({status:"graded",score,percentage,passed:percentage>=(assessment?.passingScore??50),gradedAt:new Date()}).where(eq(lectureAssignmentAttempts.id,attemptId));}
async function finalizeQuiz(attemptId:number){const db=getDb();const [attempt]=await db.select().from(monthQuizAttempts).where(eq(monthQuizAttempts.id,attemptId)).limit(1);if(!attempt)return;const answers=await db.select({points:monthQuizAnswers.awardedPoints}).from(monthQuizAnswers).where(eq(monthQuizAnswers.attemptId,attemptId));if(answers.some(answer=>answer.points===null))return;const score=answers.reduce((sum,answer)=>sum+(answer.points??0),0),percentage=attempt.maxScore?score/attempt.maxScore*100:0;const [quiz]=await db.select({passingScore:monthQuizzes.passingScore}).from(monthQuizzes).where(eq(monthQuizzes.id,attempt.quizId)).limit(1);await db.update(monthQuizAttempts).set({status:"graded",score,percentage,passed:percentage>=(quiz?.passingScore??50),gradedAt:new Date()}).where(eq(monthQuizAttempts.id,attemptId));}
function invalid(){return Response.json({error:"بيانات التصحيح غير صحيحة"},{status:400});}
