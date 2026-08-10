"use client";

import { useState } from "react";

export default function LessonCompleteButton({lessonId,initialCompleted}:{lessonId:number;initialCompleted:boolean}){
  const [completed,setCompleted]=useState(initialCompleted),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  async function toggle(){
    setBusy(true);setMessage("");
    const response=await fetch("/api/student/progress",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({lessonId,completed:!completed})});
    const data=await response.json() as {error?:string};
    if(!response.ok){setMessage(data.error||"تعذر تحديث التقدم");setBusy(false);return;}
    setCompleted(value=>!value);setBusy(false);setMessage("تم تحديث تقدمك");
  }
  return <div className="lesson-completion"><button type="button" onClick={toggle} disabled={busy} className={completed?"completed":""}>{busy?"جاري الحفظ...":completed?"✓ المحاضرة مكتملة":"تحديد كمكتملة"}</button>{message&&<small>{message}</small>}</div>;
}
