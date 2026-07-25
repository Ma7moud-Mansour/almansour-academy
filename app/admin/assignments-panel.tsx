"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

type Month = { id:number; title:string; academicYear:"first"|"second"; monthNumber:number };
type Lecture = { id:number; monthId:number; title:string };
type Assignment = { id:number; lectureId:number; title:string; description:string; instructions:string|null; durationMinutes:number|null; maxAttempts:number; passingScore:number; availableFrom:string|null; availableUntil:string|null; status:"draft"|"published"|"closed"; sortOrder:number };
type QuestionType = "single_choice"|"multiple_choice"|"true_false"|"short_answer";
type Question = { id:number; assignmentId:number; type:QuestionType; question:string; explanation:string|null; points:number; sortOrder:number };
type Option = { id:number; questionId:number; optionText:string; correct:boolean; sortOrder:number };
type Editing = { resource:"assignment"; lectureId:number; item?:Assignment } | { resource:"question"; assignmentId:number; item?:Question };

export default function AssignmentsPanel() {
  const [months,setMonths]=useState<Month[]>([]);
  const [lectures,setLectures]=useState<Lecture[]>([]);
  const [assignments,setAssignments]=useState<Assignment[]>([]);
  const [questions,setQuestions]=useState<Question[]>([]);
  const [options,setOptions]=useState<Option[]>([]);
  const [editing,setEditing]=useState<Editing|null>(null);
  const [message,setMessage]=useState("");
  const load=useCallback(async()=>{
    const [contentResponse,assignmentResponse]=await Promise.all([fetch("/api/admin/months",{cache:"no-store"}),fetch("/api/admin/assignments",{cache:"no-store"})]);
    const content=await contentResponse.json() as {months?:Month[];lectures?:Lecture[];error?:string};
    const data=await assignmentResponse.json() as {assignments?:Assignment[];questions?:Question[];options?:Option[];error?:string};
    if(!contentResponse.ok||!assignmentResponse.ok)throw new Error(content.error||data.error||"تعذر تحميل الواجبات");
    setMonths(content.months??[]);setLectures(content.lectures??[]);setAssignments(data.assignments??[]);setQuestions(data.questions??[]);setOptions(data.options??[]);
  },[]);
  useEffect(()=>{ // eslint-disable-next-line react-hooks/set-state-in-effect
    load().catch(error=>setMessage(error instanceof Error?error.message:"تعذر التحميل"));
  },[load]);

  async function save(event:FormEvent<HTMLFormElement>,extra?:Record<string,unknown>){
    event.preventDefault();if(!editing)return;
    const raw=Object.fromEntries(new FormData(event.currentTarget));
    const payload={...raw,...extra,resource:editing.resource,id:editing.item?.id,
      lectureId:editing.resource==="assignment"?editing.lectureId:undefined,
      assignmentId:editing.resource==="question"?editing.assignmentId:undefined};
    const response=await fetch("/api/admin/assignments",{method:editing.item?"PUT":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
    const data=await response.json() as {error?:string};
    if(!response.ok){setMessage(data.error||"تعذر الحفظ");return;}
    setEditing(null);setMessage("تم حفظ الواجب بنجاح");await load();
  }
  async function remove(resource:"assignment"|"question",id:number){
    if(!confirm("هل أنت متأكد من الحذف؟"))return;
    const response=await fetch("/api/admin/assignments",{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({resource,id})});
    if(!response.ok){setMessage("تعذر الحذف");return;}await load();
  }

  return <section className="admin-section assignments-admin" id="assignments">
    {message&&<div className="admin-message">{message}</div>}
    <div className="admin-section-head"><div><small>{assignments.length} واجب</small><h2>واجبات المحاضرات</h2></div></div>
    <div className="assignment-tree">{months.map(month=><article className="assignment-month" key={month.id}>
      <header><b>{month.title}</b><small>{month.academicYear==="first"?"أولى ثانوي":"تانية ثانوي"} · الشهر {month.monthNumber}</small></header>
      {lectures.filter(lecture=>lecture.monthId===month.id).map(lecture=><section key={lecture.id}>
        <div className="assignment-lecture-head"><b>{lecture.title}</b><button onClick={()=>setEditing({resource:"assignment",lectureId:lecture.id})}>+ واجب</button></div>
        {assignments.filter(item=>item.lectureId===lecture.id).map(assignment=><div className="assignment-row" key={assignment.id}>
          <div className="assignment-summary"><span className={`status ${assignment.status==="published"?"live":""}`}>{assignment.status==="published"?"منشور":assignment.status==="closed"?"مغلق":"مسودة"}</span><b>{assignment.title}</b><small>{questions.filter(question=>question.assignmentId===assignment.id).length} سؤال · {assignment.maxAttempts} محاولة</small></div>
          <div className="assignment-questions">{questions.filter(question=>question.assignmentId===assignment.id).map((question,index)=><div key={question.id}><span>{index+1}. {question.question}</span><button onClick={()=>setEditing({resource:"question",assignmentId:assignment.id,item:question})}>تعديل</button><button className="danger" onClick={()=>remove("question",question.id)}>حذف</button></div>)}
            <button className="add-question" onClick={()=>setEditing({resource:"question",assignmentId:assignment.id})}>+ إضافة سؤال</button>
          </div>
          <div className="admin-actions"><button onClick={()=>setEditing({resource:"assignment",lectureId:lecture.id,item:assignment})}>تعديل الواجب</button><button className="danger" onClick={()=>remove("assignment",assignment.id)}>حذف</button></div>
        </div>)}
      </section>)}
    </article>)}</div>
    {editing?.resource==="assignment"&&<AssignmentModal editing={editing} close={()=>setEditing(null)} save={save}/>}
    {editing?.resource==="question"&&<QuestionModal editing={editing} currentOptions={options.filter(option=>option.questionId===editing.item?.id)} close={()=>setEditing(null)} save={save}/>}
  </section>;
}

function AssignmentModal({editing,close,save}:{editing:Extract<Editing,{resource:"assignment"}>;close:()=>void;save:(event:FormEvent<HTMLFormElement>)=>void}){
  const item=editing.item;
  return <div className="admin-modal" onMouseDown={event=>event.target===event.currentTarget&&close()}><form className="content-builder-form" onSubmit={save}>
    <div className="modal-head"><h2>{item?"تعديل الواجب":"إضافة واجب"}</h2><button type="button" onClick={close}>×</button></div>
    <label>اسم الواجب<input name="title" defaultValue={item?.title??""} required/></label>
    <label>الحالة<select name="status" defaultValue={item?.status??"draft"}><option value="draft">مسودة</option><option value="published">منشور</option><option value="closed">مغلق</option></select></label>
    <label className="wide-field">الوصف<textarea name="description" defaultValue={item?.description??""} required/></label>
    <label className="wide-field">تعليمات الطالب<textarea name="instructions" defaultValue={item?.instructions??""}/></label>
    <label>المدة بالدقائق<input name="durationMinutes" type="number" min="1" defaultValue={item?.durationMinutes??""}/></label>
    <label>عدد المحاولات<input name="maxAttempts" type="number" min="1" defaultValue={item?.maxAttempts??1} required/></label>
    <label>درجة النجاح %<input name="passingScore" type="number" min="0" max="100" step=".01" defaultValue={item?.passingScore??50}/></label>
    <label>الترتيب<input name="sortOrder" type="number" min="0" defaultValue={item?.sortOrder??0}/></label>
    <label>متاح من<input name="availableFrom" type="datetime-local" defaultValue={localDate(item?.availableFrom)}/></label>
    <label>متاح حتى<input name="availableUntil" type="datetime-local" defaultValue={localDate(item?.availableUntil)}/></label>
    <button className="save-button" type="submit">حفظ الواجب</button>
  </form></div>;
}

function QuestionModal({editing,currentOptions,close,save}:{editing:Extract<Editing,{resource:"question"}>;currentOptions:Option[];close:()=>void;save:(event:FormEvent<HTMLFormElement>,extra?:Record<string,unknown>)=>void}){
  const [type,setType]=useState<QuestionType>(editing.item?.type??"single_choice");
  const initial=currentOptions.length?currentOptions.map(option=>({text:option.optionText,correct:option.correct})):[{text:"",correct:true},{text:"",correct:false}];
  const [choices,setChoices]=useState(initial);
  function changeType(next:QuestionType){setType(next);if(next==="true_false")setChoices([{text:"صح",correct:true},{text:"خطأ",correct:false}]);}
  function submit(event:FormEvent<HTMLFormElement>){
    const normalized=type==="single_choice"||type==="true_false"?choices.map((choice,index)=>({...choice,correct:index===choices.findIndex(item=>item.correct)})):choices;
    save(event,{type,options:normalized});
  }
  return <div className="admin-modal" onMouseDown={event=>event.target===event.currentTarget&&close()}><form className="content-builder-form question-form" onSubmit={submit}>
    <div className="modal-head"><h2>{editing.item?"تعديل السؤال":"إضافة سؤال"}</h2><button type="button" onClick={close}>×</button></div>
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
  </form></div>;
}

function localDate(value:string|null|undefined){if(!value)return "";const date=new Date(value);const local=new Date(date.getTime()-date.getTimezoneOffset()*60000);return local.toISOString().slice(0,16);}
