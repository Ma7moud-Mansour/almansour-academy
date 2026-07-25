"use client";
import Link from "next/link";
import { FormEvent, useState } from "react";

type Question={id:number;type:"single_choice"|"multiple_choice"|"true_false"|"short_answer";question:string;points:number;options:{id:number;text:string}[]};
type Assessment={id:number;title:string;description:string;instructions:string|null;durationMinutes:number|null;maxAttempts:number;passingScore:number};
type Answer={questionId:number;selectedOptionIds:number[];textAnswer:string};

export default function AssessmentForm({kind,assessment,questions,attemptsUsed,backHref}:{kind:"assignment"|"quiz";assessment:Assessment;questions:Question[];attemptsUsed:number;backHref:string}){
  const [answers,setAnswers]=useState<Record<number,Answer>>({});
  const [message,setMessage]=useState(""),[submitting,setSubmitting]=useState(false),[finished,setFinished]=useState(false);
  const remaining=assessment.maxAttempts-attemptsUsed;
  function select(question:Question,optionId:number,checked:boolean){
    setAnswers(current=>{const old=current[question.id]??{questionId:question.id,selectedOptionIds:[],textAnswer:""};const selected=question.type==="multiple_choice"?(checked?[...new Set([...old.selectedOptionIds,optionId])]:old.selectedOptionIds.filter(id=>id!==optionId)):[optionId];return {...current,[question.id]:{...old,selectedOptionIds:selected}};});
  }
  async function submit(event:FormEvent){
    event.preventDefault();if(!confirm("متأكد إنك عايز تسلّم إجاباتك؟"))return;setSubmitting(true);setMessage("");
    const response=await fetch(`/api/student/assessments/${kind}/${assessment.id}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({answers:questions.map(question=>answers[question.id]??{questionId:question.id,selectedOptionIds:[],textAnswer:""})})});
    const data=await response.json() as {error?:string;pendingManual?:boolean;score?:number|null;maxScore?:number;percentage?:number|null;passed?:boolean|null;attemptNumber?:number};
    setSubmitting(false);if(!response.ok){setMessage(data.error||"تعذر التسليم");return;}setFinished(true);
    setMessage(data.pendingManual?"تم التسليم، والإجابة المقالية في انتظار تصحيح الأدمن.":`تم التصحيح: ${data.score} من ${data.maxScore} (${Math.round(data.percentage??0)}%) — ${data.passed?"ناجح":"حاول مرة أخرى"}`);
  }
  return <main className="student-area assessment-page" dir="rtl"><section className="assessment-shell container"><Link href={backHref}>← الرجوع للمحتوى</Link><header><span>{kind==="quiz"?"كويز الشهر":"واجب المحاضرة"}</span><h1>{assessment.title}</h1><p>{assessment.description}</p>{assessment.instructions&&<aside>{assessment.instructions}</aside>}<div><b>{questions.length} سؤال</b><b>{assessment.durationMinutes?`${assessment.durationMinutes} دقيقة`:"بدون وقت محدد"}</b><b>المتبقي {Math.max(0,remaining)} محاولة</b><b>النجاح من {assessment.passingScore}%</b></div></header>
    {message&&<div className={finished?"assessment-result success":"assessment-result"}>{message}</div>}
    {!finished&&remaining>0?<form onSubmit={submit}>{questions.map((question,index)=><article className="assessment-question" key={question.id}><small>السؤال {index+1} · {question.points} درجة</small><h2>{question.question}</h2>{question.type==="short_answer"?<textarea value={answers[question.id]?.textAnswer??""} onChange={event=>setAnswers(current=>({...current,[question.id]:{questionId:question.id,selectedOptionIds:[],textAnswer:event.target.value}}))} placeholder="اكتب إجابتك هنا"/>:<div className="assessment-options">{question.options.map(option=><label key={option.id}><input type={question.type==="multiple_choice"?"checkbox":"radio"} name={`question-${question.id}`} checked={answers[question.id]?.selectedOptionIds.includes(option.id)??false} onChange={event=>select(question,option.id,event.target.checked)}/><span>{option.text}</span></label>)}</div>}</article>)}<button className="assessment-submit" disabled={submitting||!questions.length}>{submitting?"جاري التسليم...":"تسليم الإجابات"}</button></form>:!finished&&<div className="assessment-result">استخدمت كل المحاولات المتاحة لهذا الاختبار.</div>}</section></main>;
}
