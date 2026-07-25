"use client";

import { useCallback, useEffect, useState } from "react";

type Student = { id:number; fullName:string };
type Month = { id:number; title:string; academicYear:"first"|"second"; published:boolean };
type Lecture = { id:number; monthId:number; title:string; published:boolean };
type Access = { monthId?:number; lectureId?:number; status:"active"|"revoked"; source:"admin"|"purchase" };

export default function StudentAccessModal({student,onClose}:{student:Student;onClose:()=>void}) {
  const [months,setMonths]=useState<Month[]>([]);
  const [lectures,setLectures]=useState<Lecture[]>([]);
  const [monthAccess,setMonthAccess]=useState<Access[]>([]);
  const [lectureAccess,setLectureAccess]=useState<Access[]>([]);
  const [message,setMessage]=useState("جاري تحميل الصلاحيات...");
  const load=useCallback(async()=>{
    const response=await fetch(`/api/admin/student-access?studentId=${student.id}`,{cache:"no-store"});
    const data=await response.json() as {months?:Month[];lectures?:Lecture[];monthAccess?:Access[];lectureAccess?:Access[];error?:string};
    if(!response.ok)throw new Error(data.error||"تعذر تحميل الصلاحيات");
    setMonths(data.months??[]);setLectures(data.lectures??[]);setMonthAccess(data.monthAccess??[]);setLectureAccess(data.lectureAccess??[]);setMessage("");
  },[student.id]);
  useEffect(()=>{ // eslint-disable-next-line react-hooks/set-state-in-effect
    load().catch(error=>setMessage(error instanceof Error?error.message:"تعذر التحميل"));
  },[load]);

  async function toggle(resource:"month"|"lecture",resourceId:number,active:boolean){
    setMessage("جاري تحديث الصلاحية...");
    const response=await fetch("/api/admin/student-access",{method:active?"DELETE":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({studentId:student.id,resource,resourceId})});
    const data=await response.json() as {error?:string};
    if(!response.ok){setMessage(data.error||"تعذر تحديث الصلاحية");return;}
    await load();setMessage(active?"تم سحب الصلاحية":"تم منح الصلاحية");
  }
  const activeMonth=(id:number)=>monthAccess.some(access=>access.monthId===id&&access.status==="active");
  const activeLecture=(id:number)=>lectureAccess.some(access=>access.lectureId===id&&access.status==="active");

  return <div className="admin-modal" onMouseDown={event=>event.target===event.currentTarget&&onClose()}>
    <section className="student-access-dialog">
      <div className="modal-head"><div><small>صلاحيات المحتوى</small><h2>{student.fullName}</h2></div><button onClick={onClose}>×</button></div>
      {message&&<div className="admin-message">{message}</div>}
      <div className="access-month-list">{months.map(month=><article key={month.id}>
        <header><div><b>{month.title}</b><small>{month.academicYear==="first"?"أولى ثانوي":"تانية ثانوي"} · {month.published?"منشور":"غير منشور"}</small></div><AccessButton active={activeMonth(month.id)} onClick={()=>toggle("month",month.id,activeMonth(month.id))}/></header>
        <div>{lectures.filter(lecture=>lecture.monthId===month.id).map(lecture=><div className="access-lecture-row" key={lecture.id}><span>{lecture.title} <small>{lecture.published?"منشورة":"مسودة"}</small></span><AccessButton active={activeLecture(lecture.id)||activeMonth(month.id)} inherited={activeMonth(month.id)} onClick={()=>toggle("lecture",lecture.id,activeLecture(lecture.id))}/></div>)}</div>
      </article>)}</div>
    </section>
  </div>;
}

function AccessButton({active,inherited,onClick}:{active:boolean;inherited?:boolean;onClick:()=>void}){
  if(inherited)return <span className="access-inherited">متاحة ضمن الشهر</span>;
  return <button className={active?"access-revoke":"access-grant"} onClick={onClick}>{active?"سحب الصلاحية":"منح الصلاحية"}</button>;
}
