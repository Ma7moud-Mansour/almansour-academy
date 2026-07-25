import { and, asc, eq } from "drizzle-orm";
import { getDb } from "../db";
import {
  lectureAssignmentAnswers, lectureAssignmentAttempts, lectureAssignmentOptions,
  lectureAssignmentQuestions, lectureAssignments, monthQuizAnswers, monthQuizAttempts,
  monthQuizOptions, monthQuizQuestions, monthQuizzes,
} from "../db/schema";
import { canAccessLecture, canAccessMonth } from "./student-content";
import type { CurrentStudent } from "./student-session";
import { deterministicShuffle, expiresAt } from "./assessment-utils";

export type AssessmentKind = "assignment" | "quiz";
export type SubmittedAnswer = { questionId:number; selectedOptionIds?:number[]; textAnswer?:string };
type GenericQuestion={id:number;type:"single_choice"|"multiple_choice"|"true_false"|"short_answer";question:string;explanation:string|null;points:number;sortOrder:number};

export async function loadStudentAssessment(kind:AssessmentKind,id:number,student:CurrentStudent){
  const raw=await loadRaw(kind,id,student);if(!raw)return null;
  await expireTimedOut(kind,raw.attempts,raw.assessment.durationMinutes);
  const refreshed=await loadRaw(kind,id,student);if(!refreshed)return null;
  const active=refreshed.attempts.find(attempt=>attempt.status==="in_progress")??null;
  const questionRows=refreshed.questions as GenericQuestion[];
  const ordered=active&&kind==="quiz"&&"shuffleQuestions" in refreshed.assessment&&refreshed.assessment.shuffleQuestions
    ? deterministicShuffle(questionRows,active.id):questionRows;
  const showReview=kind==="assignment"||("showAnswersAfterSubmit" in refreshed.assessment&&refreshed.assessment.showAnswersAfterSubmit);
  const history=await buildHistory(kind,refreshed,showReview);
  return {
    assessment:refreshed.assessment,
    attemptsUsed:refreshed.attempts.length,
    activeAttempt:active?{id:active.id,attemptNumber:active.attemptNumber,startedAt:active.startedAt,expiresAt:expiresAt(active.startedAt,refreshed.assessment.durationMinutes)}:null,
    questions:active?ordered.map(question=>({
      id:question.id,type:question.type,question:question.question,points:question.points,
      options:refreshed.options.filter(option=>option.questionId===question.id).map(option=>({id:option.id,text:option.optionText})),
    })):[],
    history,
  };
}

export async function startStudentAssessment(kind:AssessmentKind,id:number,student:CurrentStudent){
  const raw=await loadRaw(kind,id,student,true);if(!raw)return {error:"الاختبار غير متاح",status:404} as const;
  await expireTimedOut(kind,raw.attempts,raw.assessment.durationMinutes);
  const latest=await loadRaw(kind,id,student,true);if(!latest)return {error:"الاختبار غير متاح",status:404} as const;
  const active=latest.attempts.find(attempt=>attempt.status==="in_progress");
  if(active)return {ok:true,attemptId:active.id} as const;
  if(latest.attempts.length>=latest.assessment.maxAttempts)return {error:"استخدمت كل المحاولات المتاحة",status:409} as const;
  const attemptNumber=latest.attempts.length+1,maxScore=latest.questions.reduce((sum,question)=>sum+question.points,0),db=getDb();
  try{
    const [attempt]=kind==="assignment"
      ?await db.insert(lectureAssignmentAttempts).values({assignmentId:id,studentId:student.id,attemptNumber,status:"in_progress",maxScore}).returning({id:lectureAssignmentAttempts.id})
      :await db.insert(monthQuizAttempts).values({quizId:id,studentId:student.id,attemptNumber,status:"in_progress",maxScore}).returning({id:monthQuizAttempts.id});
    return {ok:true,attemptId:attempt.id} as const;
  }catch{
    const concurrent=await loadRaw(kind,id,student,true);const found=concurrent?.attempts.find(attempt=>attempt.status==="in_progress");
    if(found)return {ok:true,attemptId:found.id} as const;
    return {error:"تعذر بدء المحاولة، حاول مرة أخرى",status:409} as const;
  }
}

export async function submitStudentAssessment(kind:AssessmentKind,id:number,student:CurrentStudent,submitted:SubmittedAnswer[]){
  const raw=await loadRaw(kind,id,student,true);if(!raw)return {error:"الاختبار غير متاح",status:404} as const;
  await expireTimedOut(kind,raw.attempts,raw.assessment.durationMinutes);
  const latest=await loadRaw(kind,id,student,true);if(!latest)return {error:"الاختبار غير متاح",status:404} as const;
  const attempt=latest.attempts.find(item=>item.status==="in_progress");
  if(!attempt)return {error:"لا توجد محاولة نشطة أو انتهى الوقت",status:409} as const;
  const answerMap=new Map(submitted.map(answer=>[answer.questionId,answer]));
  const questionIds=new Set(latest.questions.map(question=>question.id));
  if(submitted.some(answer=>!questionIds.has(answer.questionId)))return {error:"الإجابات غير صحيحة",status:400} as const;
  if(submitted.some(answer=>(answer.selectedOptionIds??[]).some(optionId=>!latest.options.some(option=>option.questionId===answer.questionId&&option.id===optionId))))return {error:"أحد الاختيارات غير صالح",status:400} as const;
  const maxScore=latest.questions.reduce((sum,question)=>sum+question.points,0);
  const pendingManual=latest.questions.some(question=>question.type==="short_answer");
  let score=0;
  const graded=latest.questions.map(question=>{
    const answer=answerMap.get(question.id),selected=[...new Set((answer?.selectedOptionIds??[]).filter(Number.isInteger))].sort((a,b)=>a-b);
    if(question.type==="short_answer")return {questionId:question.id,selectedOptionIds:[],textAnswer:(answer?.textAnswer??"").trim()||null,correct:null,awardedPoints:null};
    const allowed=latest.options.filter(option=>option.questionId===question.id),correctIds=allowed.filter(option=>option.correct).map(option=>option.id).sort((a,b)=>a-b);
    const correct=selected.length===correctIds.length&&selected.every((value,index)=>value===correctIds[index]),awardedPoints=correct?question.points:0;score+=awardedPoints;
    return {questionId:question.id,selectedOptionIds:selected,textAnswer:null,correct,awardedPoints};
  });
  const percentage=maxScore?score/maxScore*100:0,passed=!pendingManual&&percentage>=latest.assessment.passingScore,now=new Date(),db=getDb();
  const status=pendingManual?"submitted":"graded";
  if(kind==="assignment"){
    await db.transaction(async tx=>{
      const [claimed]=await tx.update(lectureAssignmentAttempts).set({status,score:pendingManual?null:score,maxScore,percentage:pendingManual?null:percentage,passed:pendingManual?null:passed,submittedAt:now,gradedAt:pendingManual?null:now}).where(and(eq(lectureAssignmentAttempts.id,attempt.id),eq(lectureAssignmentAttempts.status,"in_progress"))).returning({id:lectureAssignmentAttempts.id});
      if(!claimed)throw new Error("ATTEMPT_ALREADY_CLOSED");
      if(graded.length)await tx.insert(lectureAssignmentAnswers).values(graded.map(answer=>({attemptId:attempt.id,...answer})));
    });
  }else{
    await db.transaction(async tx=>{
      const [claimed]=await tx.update(monthQuizAttempts).set({status,score:pendingManual?null:score,maxScore,percentage:pendingManual?null:percentage,passed:pendingManual?null:passed,submittedAt:now,gradedAt:pendingManual?null:now}).where(and(eq(monthQuizAttempts.id,attempt.id),eq(monthQuizAttempts.status,"in_progress"))).returning({id:monthQuizAttempts.id});
      if(!claimed)throw new Error("ATTEMPT_ALREADY_CLOSED");
      if(graded.length)await tx.insert(monthQuizAnswers).values(graded.map(answer=>({attemptId:attempt.id,...answer})));
    });
  }
  return {ok:true,pendingManual,score:pendingManual?null:score,maxScore,percentage:pendingManual?null:percentage,passed:pendingManual?null:passed,attemptNumber:attempt.attemptNumber} as const;
}

async function loadRaw(kind:AssessmentKind,id:number,student:CurrentStudent,enforceWindow=false){
  const db=getDb(),now=new Date();
  if(kind==="assignment"){
    const [assessment]=await db.select().from(lectureAssignments).where(and(eq(lectureAssignments.id,id),eq(lectureAssignments.status,"published"))).limit(1);
    if(!assessment||!await canAccessLecture(student,assessment.lectureId)||(enforceWindow&&!inWindow(assessment,now)))return null;
    const [questions,allOptions,attempts]=await Promise.all([
      db.select().from(lectureAssignmentQuestions).where(eq(lectureAssignmentQuestions.assignmentId,id)).orderBy(asc(lectureAssignmentQuestions.sortOrder),asc(lectureAssignmentQuestions.id)),
      db.select().from(lectureAssignmentOptions).orderBy(asc(lectureAssignmentOptions.sortOrder),asc(lectureAssignmentOptions.id)),
      db.select().from(lectureAssignmentAttempts).where(and(eq(lectureAssignmentAttempts.assignmentId,id),eq(lectureAssignmentAttempts.studentId,student.id))).orderBy(asc(lectureAssignmentAttempts.attemptNumber)),
    ]);const ids=new Set(questions.map(question=>question.id));return {assessment,questions,options:allOptions.filter(option=>ids.has(option.questionId)),attempts};
  }
  const [assessment]=await db.select().from(monthQuizzes).where(and(eq(monthQuizzes.id,id),eq(monthQuizzes.status,"published"))).limit(1);
  if(!assessment||!await canAccessMonth(student,assessment.monthId)||(enforceWindow&&!inWindow(assessment,now)))return null;
  const [questions,allOptions,attempts]=await Promise.all([
    db.select().from(monthQuizQuestions).where(eq(monthQuizQuestions.quizId,id)).orderBy(asc(monthQuizQuestions.sortOrder),asc(monthQuizQuestions.id)),
    db.select().from(monthQuizOptions).orderBy(asc(monthQuizOptions.sortOrder),asc(monthQuizOptions.id)),
    db.select().from(monthQuizAttempts).where(and(eq(monthQuizAttempts.quizId,id),eq(monthQuizAttempts.studentId,student.id))).orderBy(asc(monthQuizAttempts.attemptNumber)),
  ]);const ids=new Set(questions.map(question=>question.id));return {assessment,questions,options:allOptions.filter(option=>ids.has(option.questionId)),attempts};
}

async function expireTimedOut(kind:AssessmentKind,attempts:{id:number;status:string;startedAt:Date}[],duration:number|null){
  if(!duration)return;const db=getDb(),now=Date.now();
  for(const attempt of attempts.filter(item=>item.status==="in_progress"&&item.startedAt.getTime()+duration*60_000<=now)){
    if(kind==="assignment")await db.update(lectureAssignmentAttempts).set({status:"expired",submittedAt:new Date()}).where(and(eq(lectureAssignmentAttempts.id,attempt.id),eq(lectureAssignmentAttempts.status,"in_progress")));
    else await db.update(monthQuizAttempts).set({status:"expired",submittedAt:new Date()}).where(and(eq(monthQuizAttempts.id,attempt.id),eq(monthQuizAttempts.status,"in_progress")));
  }
}

async function buildHistory(kind:AssessmentKind,raw:Awaited<ReturnType<typeof loadRaw>> extends infer T?NonNullable<T>:never,showReview:boolean){
  const db=getDb(),history=[];
  for(const attempt of raw.attempts.filter(item=>item.status!=="in_progress").slice().reverse()){
    const answers=kind==="assignment"
      ?await db.select().from(lectureAssignmentAnswers).where(eq(lectureAssignmentAnswers.attemptId,attempt.id))
      :await db.select().from(monthQuizAnswers).where(eq(monthQuizAnswers.attemptId,attempt.id));
    history.push({id:attempt.id,attemptNumber:attempt.attemptNumber,status:attempt.status,score:attempt.score,maxScore:attempt.maxScore,percentage:attempt.percentage,passed:attempt.passed,startedAt:attempt.startedAt,submittedAt:attempt.submittedAt,
      review:showReview&&attempt.status==="graded"?raw.questions.map(question=>{const answer=answers.find(item=>item.questionId===question.id);return {questionId:question.id,question:question.question,explanation:question.explanation,awardedPoints:answer?.awardedPoints??0,points:question.points,textAnswer:answer?.textAnswer??null,selectedOptions:raw.options.filter(option=>answer?.selectedOptionIds.includes(option.id)).map(option=>option.optionText),correctOptions:raw.options.filter(option=>option.questionId===question.id&&option.correct).map(option=>option.optionText)};}):[],
    });
  }return history;
}
function inWindow(item:{availableFrom:Date|null;availableUntil:Date|null},now:Date){return (!item.availableFrom||item.availableFrom<=now)&&(!item.availableUntil||item.availableUntil>=now);}
