import { and, asc, eq } from "drizzle-orm";
import { getDb } from "../db";
import {
  lectureAssignmentAnswers, lectureAssignmentAttempts, lectureAssignmentOptions,
  lectureAssignmentQuestions, lectureAssignments, monthQuizAnswers, monthQuizAttempts,
  monthQuizOptions, monthQuizQuestions, monthQuizzes,
} from "../db/schema";
import { canAccessLecture, canAccessMonth } from "./student-content";
import type { CurrentStudent } from "./student-session";

export type AssessmentKind = "assignment" | "quiz";
export type SubmittedAnswer = { questionId:number; selectedOptionIds?:number[]; textAnswer?:string };

export async function loadStudentAssessment(kind:AssessmentKind,id:number,student:CurrentStudent){
  const raw=await loadRaw(kind,id,student);if(!raw)return null;
  return {
    assessment:raw.assessment,
    attemptsUsed:raw.attempts.length,
    questions:raw.questions.map(question=>({
      id:question.id,type:question.type,question:question.question,points:question.points,
      options:raw.options.filter(option=>option.questionId===question.id).map(option=>({id:option.id,text:option.optionText})),
    })),
  };
}

export async function submitStudentAssessment(kind:AssessmentKind,id:number,student:CurrentStudent,submitted:SubmittedAnswer[]){
  const raw=await loadRaw(kind,id,student);if(!raw)return {error:"الاختبار غير متاح",status:404} as const;
  if(raw.attempts.length>=raw.assessment.maxAttempts)return {error:"استخدمت كل المحاولات المتاحة",status:409} as const;
  const answerMap=new Map(submitted.map(answer=>[answer.questionId,answer]));
  const validQuestionIds=new Set(raw.questions.map(question=>question.id));
  if(submitted.some(answer=>!validQuestionIds.has(answer.questionId)))return {error:"الإجابات غير صحيحة",status:400} as const;
  if(submitted.some(answer=>(answer.selectedOptionIds??[]).some(optionId=>!raw.options.some(option=>option.questionId===answer.questionId&&option.id===optionId))))return {error:"أحد الاختيارات غير صالح",status:400} as const;
  const maxScore=raw.questions.reduce((sum,question)=>sum+question.points,0);
  const pendingManual=raw.questions.some(question=>question.type==="short_answer");
  let score=0;
  const graded=raw.questions.map(question=>{
    const answer=answerMap.get(question.id);
    const selected=[...new Set((answer?.selectedOptionIds??[]).filter(Number.isInteger))].sort((a,b)=>a-b);
    if(question.type==="short_answer")return {questionId:question.id,selectedOptionIds:[],textAnswer:(answer?.textAnswer??"").trim()||null,correct:null,awardedPoints:null};
    const allowed=raw.options.filter(option=>option.questionId===question.id);
    const correctIds=allowed.filter(option=>option.correct).map(option=>option.id).sort((a,b)=>a-b);
    const correct=selected.length===correctIds.length&&selected.every((value,index)=>value===correctIds[index]);
    const awardedPoints=correct?question.points:0;score+=awardedPoints;
    return {questionId:question.id,selectedOptionIds:selected,textAnswer:null,correct,awardedPoints};
  });
  const percentage=maxScore?score/maxScore*100:0;
  const passed=!pendingManual&&percentage>=raw.assessment.passingScore;
  const now=new Date(),attemptNumber=raw.attempts.length+1,db=getDb();
  try{
    if(kind==="assignment"){
      await db.transaction(async tx=>{const [attempt]=await tx.insert(lectureAssignmentAttempts).values({assignmentId:id,studentId:student.id,attemptNumber,status:pendingManual?"submitted":"graded",score:pendingManual?null:score,maxScore,percentage:pendingManual?null:percentage,passed:pendingManual?null:passed,submittedAt:now,gradedAt:pendingManual?null:now}).returning();if(graded.length)await tx.insert(lectureAssignmentAnswers).values(graded.map(answer=>({attemptId:attempt.id,...answer})));});
    }else{
      await db.transaction(async tx=>{const [attempt]=await tx.insert(monthQuizAttempts).values({quizId:id,studentId:student.id,attemptNumber,status:pendingManual?"submitted":"graded",score:pendingManual?null:score,maxScore,percentage:pendingManual?null:percentage,passed:pendingManual?null:passed,submittedAt:now,gradedAt:pendingManual?null:now}).returning();if(graded.length)await tx.insert(monthQuizAnswers).values(graded.map(answer=>({attemptId:attempt.id,...answer})));});
    }
  }catch(cause){throw cause;}
  return {ok:true,pendingManual,score:pendingManual?null:score,maxScore,percentage:pendingManual?null:percentage,passed:pendingManual?null:passed,attemptNumber} as const;
}

async function loadRaw(kind:AssessmentKind,id:number,student:CurrentStudent){
  const db=getDb(),now=new Date();
  if(kind==="assignment"){
    const [assessment]=await db.select().from(lectureAssignments).where(and(eq(lectureAssignments.id,id),eq(lectureAssignments.status,"published"))).limit(1);
    if(!assessment||!await canAccessLecture(student,assessment.lectureId)||!inWindow(assessment,now))return null;
    const [questions,options,attempts]=await Promise.all([
      db.select().from(lectureAssignmentQuestions).where(eq(lectureAssignmentQuestions.assignmentId,id)).orderBy(asc(lectureAssignmentQuestions.sortOrder),asc(lectureAssignmentQuestions.id)),
      db.select().from(lectureAssignmentOptions).orderBy(asc(lectureAssignmentOptions.sortOrder),asc(lectureAssignmentOptions.id)),
      db.select({id:lectureAssignmentAttempts.id}).from(lectureAssignmentAttempts).where(and(eq(lectureAssignmentAttempts.assignmentId,id),eq(lectureAssignmentAttempts.studentId,student.id))),
    ]);
    const ids=new Set(questions.map(question=>question.id));return {assessment,questions,options:options.filter(option=>ids.has(option.questionId)),attempts};
  }
  const [assessment]=await db.select().from(monthQuizzes).where(and(eq(monthQuizzes.id,id),eq(monthQuizzes.status,"published"))).limit(1);
  if(!assessment||!await canAccessMonth(student,assessment.monthId)||!inWindow(assessment,now))return null;
  const [questions,options,attempts]=await Promise.all([
    db.select().from(monthQuizQuestions).where(eq(monthQuizQuestions.quizId,id)).orderBy(asc(monthQuizQuestions.sortOrder),asc(monthQuizQuestions.id)),
    db.select().from(monthQuizOptions).orderBy(asc(monthQuizOptions.sortOrder),asc(monthQuizOptions.id)),
    db.select({id:monthQuizAttempts.id}).from(monthQuizAttempts).where(and(eq(monthQuizAttempts.quizId,id),eq(monthQuizAttempts.studentId,student.id))),
  ]);
  const ids=new Set(questions.map(question=>question.id));return {assessment,questions,options:options.filter(option=>ids.has(option.questionId)),attempts};
}
function inWindow(item:{availableFrom:Date|null;availableUntil:Date|null},now:Date){return (!item.availableFrom||item.availableFrom<=now)&&(!item.availableUntil||item.availableUntil>=now);}
