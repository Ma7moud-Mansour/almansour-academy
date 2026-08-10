"use client";
import { useCallback, useEffect, useState } from "react";
type Item={kind:"assignment"|"quiz";attemptId:number;studentName:string;assessmentTitle:string;answerId:number;question:string;textAnswer:string|null;points:number};
export default function GradingPanel(){
  const [items,setItems]=useState<Item[]>([]),[scores,setScores]=useState<Record<number,string>>({}),[message,setMessage]=useState("");
  const load=useCallback(async()=>{const response=await fetch("/api/admin/grading",{cache:"no-store"}),data=await response.json() as {items?:Item[];error?:string};if(!response.ok)throw new Error(data.error||"تعذر تحميل التصحيح");setItems(data.items??[]);},[]);
  useEffect(()=>{ // eslint-disable-next-line react-hooks/set-state-in-effect
    load().catch(error=>setMessage(error instanceof Error?error.message:"تعذر التحميل"));
  },[load]);
  async function grade(item:Item){const response=await fetch("/api/admin/grading",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:item.kind,answerId:item.answerId,awardedPoints:scores[item.answerId]})});const data=await response.json() as {error?:string};if(!response.ok){setMessage(data.error||"تعذر الحفظ");return;}setMessage("تم حفظ الدرجة");await load();}
  return <section className="admin-section" id="grading">{message&&<div className="admin-message">{message}</div>}<div className="admin-section-head"><div><small>{items.length} إجابة</small><h2>التصحيح اليدوي</h2></div></div><div className="grading-list">{items.map(item=><article key={`${item.kind}-${item.answerId}`}><header><b>{item.studentName}</b><span>{item.assessmentTitle} · {item.kind==="quiz"?"كويز":"واجب"}</span></header><h3>{item.question}</h3><p>{item.textAnswer||"لم يكتب الطالب إجابة"}</p><div><label>الدرجة من {item.points}<input type="number" min="0" max={item.points} step=".25" value={scores[item.answerId]??""} onChange={event=>setScores(current=>({...current,[item.answerId]:event.target.value}))}/></label><button disabled={scores[item.answerId]==null||scores[item.answerId]===""} onClick={()=>grade(item)}>حفظ الدرجة</button></div></article>)}{!items.length&&<p className="empty-admin-row">لا توجد إجابات في انتظار التصحيح.</p>}</div></section>;
}
