"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import AccessibleModal from "./accessible-modal";
import ConfirmDialog from "../confirm-dialog";

type Kind = "assignment" | "quiz";
type Course = { id:number; title:string; published:boolean };
type Module = { id:number; courseId:number; title:string };
type Lesson = { id:number; moduleId:number; title:string };
type Assessment = {
  id:number; courseId:number; moduleId:number|null; lessonId:number|null; title:string; description:string;
  instructions:string|null; durationMinutes:number|null; maxAttempts:number; passingScore:number;
  shuffleQuestions?:boolean; showAnswersAfterSubmit?:boolean; availableFrom:string|null; availableUntil:string|null;
  status:"draft"|"published"|"closed"; sortOrder:number;
};
type QuestionType = "single_choice"|"multiple_choice"|"true_false"|"short_answer";
type Question = { id:number; assignmentId?:number; quizId?:number; type:QuestionType; question:string; explanation:string|null; points:number; sortOrder:number };
type Option = { id:number; questionId:number; optionText:string; correct:boolean; sortOrder:number };
type Editing = { resource:"assessment"; courseId:number; item?:Assessment } | { resource:"question"; assessmentId:number; item?:Question };

export default function AssessmentAdminPanel({ kind }: { kind:Kind }) {
  const singular = kind === "assignment" ? "الواجب" : "الاختبار";
  const plural = kind === "assignment" ? "الواجبات" : "الاختبارات";
  const resource = kind === "assignment" ? "assignment" : "quiz";
  const endpoint = `/api/admin/${kind === "assignment" ? "assignments" : "quizzes"}`;
  const [courses,setCourses]=useState<Course[]>([]),[modules,setModules]=useState<Module[]>([]),[lessons,setLessons]=useState<Lesson[]>([]);
  const [assessments,setAssessments]=useState<Assessment[]>([]),[questions,setQuestions]=useState<Question[]>([]),[options,setOptions]=useState<Option[]>([]);
  const [loaded,setLoaded]=useState(false),[loading,setLoading]=useState(true),[loadError,setLoadError]=useState("");
  const [editing,setEditing]=useState<Editing|null>(null),[pendingDelete,setPendingDelete]=useState<{target:"assessment"|"question";id:number}|null>(null),[message,setMessage]=useState("");

  const activeLoad=useRef<AbortController|null>(null);
  const load=useCallback(async()=>{
    activeLoad.current?.abort();
    const controller=new AbortController();
    activeLoad.current=controller;
    const signal=AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    setLoading(true);
    setLoadError("");
    try{
      const [contentResponse,assessmentResponse]=await Promise.all([
        fetch("/api/admin/courses?targets="+kind,{cache:"no-store",signal}),
        fetch(endpoint,{cache:"no-store",signal}),
      ]);
      const content=await contentResponse.json() as {courses?:Course[];modules?:Module[];lessons?:Lesson[];error?:string};
      const data=await assessmentResponse.json() as {assignments?:Assessment[];quizzes?:Assessment[];questions?:Question[];options?:Option[];error?:string};
      if(controller.signal.aborted)return;
      if(!contentResponse.ok||!assessmentResponse.ok)throw new Error(content.error||data.error||`تعذر تحميل ${plural}`);
      setCourses(content.courses??[]);setModules(content.modules??[]);setLessons(content.lessons??[]);
      setAssessments(kind==="assignment"?data.assignments??[]:data.quizzes??[]);setQuestions(data.questions??[]);setOptions(data.options??[]);
      setLoaded(true);
    }catch(error){
      if(!controller.signal.aborted)setLoadError(error instanceof Error && error.name!=="TimeoutError"?error.message:`تعذر تحميل ${plural}. راجع الاتصال وأعد المحاولة.`);
    }finally{
      if(!controller.signal.aborted)setLoading(false);
    }
  },[endpoint,kind,plural]);

  useEffect(()=>{ // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    return ()=>activeLoad.current?.abort();
  },[load]);
  const ready=loaded&&!loading&&!loadError;

  async function save(event:FormEvent<HTMLFormElement>,extra?:Record<string,unknown>){
    event.preventDefault();if(!editing)return;
    const raw=Object.fromEntries(new FormData(event.currentTarget));
    const iso=(v:FormDataEntryValue|undefined)=>v?new Date(String(v)).toISOString():null;
    const payload={...raw,availableFrom:iso(raw.availableFrom),availableUntil:iso(raw.availableUntil),...extra,resource:editing.resource==="assessment"?resource:"question",id:editing.item?.id,
      courseId:editing.resource==="assessment"?raw.courseId:undefined,moduleId:editing.resource==="assessment"?raw.moduleId:undefined,
      lessonId:editing.resource==="assessment"?raw.lessonId:undefined,
      [`${resource}Id`]:editing.resource==="question"?editing.assessmentId:undefined,
      shuffleQuestions:raw.shuffleQuestions==="on",showAnswersAfterSubmit:raw.showAnswersAfterSubmit==="on"};
    const response=await fetch(endpoint,{method:editing.item?"PUT":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
    const data=await response.json() as {error?:string};
    if(!response.ok){setMessage(data.error||"تعذر الحفظ");return;}
    setEditing(null);setMessage(`تم حفظ ${singular} بنجاح`);await load();
  }

  function remove(target:"assessment"|"question",id:number){
    setPendingDelete({target,id});
  }
  async function confirmRemove(){
    if(!pendingDelete)return;
    const {target,id}=pendingDelete;
    setPendingDelete(null);
    const response=await fetch(endpoint,{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({resource:target==="assessment"?resource:"question",id})});
    const data=await response.json().catch(()=>({})) as {error?:string};
    if(!response.ok){setMessage(data.error||"تعذر الحذف");return;}await load();
  }

  function assessmentQuestions(item:Assessment){return questions.filter(question=>(kind==="assignment"?question.assignmentId:question.quizId)===item.id);}
  function targetLabel(item:Assessment){
    const lesson=lessons.find(row=>row.id===item.lessonId);if(lesson)return `محاضرة: ${lesson.title}`;
    const courseModule=modules.find(row=>row.id===item.moduleId);return courseModule?`وحدة: ${courseModule.title}`:"الكورس بالكامل";
  }

  return <section className="admin-section assignments-admin" id={kind==="assignment"?"assignments":"quizzes"} aria-busy={loading}>
    {loading&&<p role="status">{loaded?`جارٍ تحديث ${plural}…`:`جارٍ تحميل ${plural}…`}</p>}
    {loadError&&<p role="alert">{loadError} {loaded&&"تظهر آخر نتيجة متاحة."} <button type="button" onClick={()=>void load()}>إعادة المحاولة</button></p>}
    {message&&<div className="admin-message">{message}</div>}
    <div className="admin-section-head"><div>{ready&&<small>{assessments.length} عنصر</small>}<h2>{plural}</h2></div></div>
    <div className="assignment-tree">{courses.map(course=><article className="assignment-month" key={course.id}>
      <header><div><b>{course.title}</b><small>{course.published?"منشور":"مسودة"}</small></div><button className="add-question" onClick={()=>setEditing({resource:"assessment",courseId:course.id})}>+ {singular}</button></header>
      {assessments.filter(item=>item.courseId===course.id).map(item=><div className="assignment-row" key={item.id}>
        <div className="assignment-summary"><span className={`status ${item.status==="published"?"live":""}`}>{item.status==="published"?"منشور":item.status==="closed"?"مغلق":"مسودة"}</span><b>{item.title}</b><small>{targetLabel(item)} · {assessmentQuestions(item).length} سؤال · {item.maxAttempts} محاولة</small></div>
        <div className="assignment-questions">{assessmentQuestions(item).map((question,index)=><div key={question.id}><span>{index+1}. {question.question}</span><button onClick={()=>setEditing({resource:"question",assessmentId:item.id,item:question})}>تعديل</button><button className="danger" onClick={()=>remove("question",question.id)}>حذف</button></div>)}<button className="add-question" onClick={()=>setEditing({resource:"question",assessmentId:item.id})}>+ إضافة سؤال</button></div>
        <div className="admin-actions"><button onClick={()=>setEditing({resource:"assessment",courseId:course.id,item})}>تعديل</button><button className="danger" onClick={()=>remove("assessment",item.id)}>حذف</button></div>
      </div>)}
    </article>)}</div>
    {ready&&!courses.length&&<div className="student-empty"><h3>أضف كورسًا أولًا قبل إنشاء {plural}</h3></div>}
    {editing?.resource==="assessment"&&<AssessmentModal kind={kind} editing={editing} courses={courses} close={()=>setEditing(null)} save={save}/>}
    {editing?.resource==="question"&&<QuestionModal editing={editing} currentOptions={options.filter(option=>option.questionId===editing.item?.id)} close={()=>setEditing(null)} save={save}/>}
    <ConfirmDialog
      open={Boolean(pendingDelete)}
      danger
      title="تأكيد الحذف"
      message={pendingDelete?.target==="assessment"?`هل أنت متأكد من حذف هذا ${singular} نهائيًا؟`:"هل أنت متأكد من حذف هذا السؤال نهائيًا؟"}
      confirmLabel="حذف نهائي"
      onConfirm={confirmRemove}
      onCancel={()=>setPendingDelete(null)}
    />
  </section>;
}

function AssessmentModal({kind,editing,courses,close,save}:{kind:Kind;editing:Extract<Editing,{resource:"assessment"}>;courses:Course[];close:()=>void;save:(event:FormEvent<HTMLFormElement>)=>void}){
  const item=editing.item;
  const [courseId,setCourseId]=useState(item?.courseId??editing.courseId),[moduleId,setModuleId]=useState(item?.moduleId??0);
  const [attempt,retry]=useState(0);
  const [curriculum,setCurriculum]=useState<{course:number;attempt:number;modules:Module[];lessons:Lesson[];failed?:boolean}>();
  useEffect(()=>{
    const controller=new AbortController();
    async function load(){
      try {
        const r=await fetch("/api/admin/courses?courseId="+courseId,{cache:"no-store",signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});
        if(!r.ok)throw Error();
        const data=await r.json();
        if(!data.courses?.length||!Array.isArray(data.modules)||!Array.isArray(data.lessons))throw Error();
        if(!controller.signal.aborted)setCurriculum({course:courseId,attempt,modules:data.modules,lessons:data.lessons});
      }catch{
        if(!controller.signal.aborted)setCurriculum({course:courseId,attempt,modules:[],lessons:[],failed:true});
      }
    }
    void load();
    return ()=>controller.abort();
  },[courseId,attempt]);
  const current=curriculum?.course===courseId && curriculum.attempt===attempt ? curriculum : null;
  const filteredModules=current?.modules??[];
  const filteredLessons=useMemo(()=>current?.lessons.filter(lesson=>lesson.moduleId===moduleId)??[],[current,moduleId]);
  const label=kind==="assignment"?"الواجب":"الاختبار";
  return <AccessibleModal onClose={close} labelledBy="assessment-editor-title"><form className="content-builder-form" onSubmit={event=>{if(current&&!current.failed)save(event);else event.preventDefault();}}>
    <div className="modal-head"><h2 id="assessment-editor-title">{item?"تعديل":"إضافة"} {label}</h2><button type="button" onClick={close} aria-label="إغلاق نافذة التقييم">×</button></div>
    <label>الكورس<select name="courseId" value={courseId} onChange={event=>{setCourseId(Number(event.target.value));setModuleId(0);setCurriculum(undefined);}} required>{courses.map(course=><option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
    {!current ? <p role="status">جارٍ تحميل محتوى الكورس…</p> : current.failed ?
      <p role="alert">تعذر تحميل محتوى الكورس. <button type="button" onClick={()=>retry(n=>n+1)}>إعادة المحاولة</button></p> : <>
    <label>الوحدة (اختياري)<select name="moduleId" value={moduleId} onChange={event=>setModuleId(Number(event.target.value))}><option value="">الكورس بالكامل</option>{filteredModules.map(module=><option key={module.id} value={module.id}>{module.title}</option>)}</select></label>
    <label>المحاضرة (اختياري)<select name="lessonId" key={moduleId} defaultValue={item?.moduleId===moduleId?item.lessonId??"":""} disabled={!moduleId}><option value="">بدون محاضرة محددة</option>{filteredLessons.map(lesson=><option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}</select></label>
    </>}
    <label>اسم {label}<input name="title" defaultValue={item?.title??""} required/></label>
    <label>الحالة<select name="status" defaultValue={item?.status??"draft"}><option value="draft">مسودة</option><option value="published">منشور</option><option value="closed">مغلق</option></select></label>
    <label className="wide-field">الوصف<textarea name="description" defaultValue={item?.description??""} required/></label>
    <label className="wide-field">تعليمات الطالب<textarea name="instructions" defaultValue={item?.instructions??""}/></label>
    <label>المدة بالدقائق<input name="durationMinutes" type="number" min="1" defaultValue={item?.durationMinutes??""}/></label>
    <label>عدد المحاولات<input name="maxAttempts" type="number" min="1" defaultValue={item?.maxAttempts??1} required/></label>
    <label>درجة النجاح %<input name="passingScore" type="number" min="0" max="100" step=".01" defaultValue={item?.passingScore??50}/></label>
    <label>الترتيب<input name="sortOrder" type="number" min="0" defaultValue={item?.sortOrder??0}/></label>
    <label>متاح من (بتوقيت جهازك)<input name="availableFrom" type="datetime-local" defaultValue={localDate(item?.availableFrom)}/></label>
    <label>متاح حتى (بتوقيت جهازك)<input name="availableUntil" type="datetime-local" defaultValue={localDate(item?.availableUntil)}/></label>
    {kind==="quiz"&&<><label className="publish-check"><input name="shuffleQuestions" type="checkbox" defaultChecked={item?.shuffleQuestions??false}/> ترتيب الأسئلة عشوائي</label><label className="publish-check"><input name="showAnswersAfterSubmit" type="checkbox" defaultChecked={item?.showAnswersAfterSubmit??true}/> إظهار الإجابات بعد التسليم</label></>}
    <button className="save-button" disabled={!current||current.failed} type="submit">حفظ {label}</button>
  </form></AccessibleModal>;
}

function QuestionModal({editing,currentOptions,close,save}:{editing:Extract<Editing,{resource:"question"}>;currentOptions:Option[];close:()=>void;save:(event:FormEvent<HTMLFormElement>,extra?:Record<string,unknown>)=>void}){
  const [type,setType]=useState<QuestionType>(editing.item?.type??"single_choice");
  const initial=currentOptions.length?currentOptions.map(option=>({text:option.optionText,correct:option.correct})):[{text:"",correct:true},{text:"",correct:false}];
  const [choices,setChoices]=useState(initial);
  function changeType(next:QuestionType){setType(next);if(next==="true_false")setChoices([{text:"صح",correct:true},{text:"خطأ",correct:false}]);}
  function submit(event:FormEvent<HTMLFormElement>){
    const firstCorrect=choices.findIndex(item=>item.correct);
    const normalized=type==="single_choice"||type==="true_false"?choices.map((choice,index)=>({...choice,correct:index===(firstCorrect<0?0:firstCorrect)})):choices;
    save(event,{type,options:type==="short_answer"?[]:normalized});
  }
  return <AccessibleModal onClose={close} labelledBy="question-editor-title"><form className="content-builder-form question-form" onSubmit={submit}>
    <div className="modal-head"><h2 id="question-editor-title">{editing.item?"تعديل السؤال":"إضافة سؤال"}</h2><button type="button" onClick={close} aria-label="إغلاق نافذة السؤال">×</button></div>
    <label>نوع السؤال<select value={type} onChange={event=>changeType(event.target.value as QuestionType)}><option value="single_choice">اختيار واحد</option><option value="multiple_choice">أكثر من اختيار</option><option value="true_false">صح أو خطأ</option><option value="short_answer">إجابة قصيرة</option></select></label>
    <label>الدرجة<input name="points" type="number" min=".25" step=".25" defaultValue={editing.item?.points??1}/></label>
    <label className="wide-field">السؤال<textarea name="question" defaultValue={editing.item?.question??""} required/></label>
    <label className="wide-field">شرح الإجابة بعد التصحيح<textarea name="explanation" defaultValue={editing.item?.explanation??""}/></label>
    <label>الترتيب<input name="sortOrder" type="number" min="0" defaultValue={editing.item?.sortOrder??0}/></label>
    {type!=="short_answer"&&<div className="question-options"><b>الاختيارات — علّم الإجابة الصحيحة</b>{choices.map((choice,index)=><div key={index}>
      <input type={type==="multiple_choice"?"checkbox":"radio"} name="correctChoice" checked={choice.correct} onChange={event=>setChoices(items=>items.map((item,itemIndex)=>({...item,correct:type==="multiple_choice"?itemIndex===index?event.target.checked:item.correct:itemIndex===index})))}/>
      <input value={choice.text} disabled={type==="true_false"} onChange={event=>setChoices(items=>items.map((item,itemIndex)=>itemIndex===index?{...item,text:event.target.value}:item))} placeholder={`الاختيار ${index+1}`}/>
      {type!=="true_false"&&choices.length>2&&<button type="button" onClick={()=>setChoices(items=>items.filter((_,itemIndex)=>itemIndex!==index))}>حذف</button>}
    </div>)}{type!=="true_false"&&<button type="button" onClick={()=>setChoices(items=>[...items,{text:"",correct:false}])}>+ اختيار جديد</button>}</div>}
    <button className="save-button" type="submit">حفظ السؤال</button>
  </form></AccessibleModal>;
}

function localDate(value:string|null|undefined){if(!value)return "";const date=new Date(value);const local=new Date(date.getTime()-date.getTimezoneOffset()*60000);return local.toISOString().slice(0,16);}
