"use client";

import { useCallback, useEffect, useState } from "react";
import AccessibleModal from "./accessible-modal";

type Student = { id:number; fullName:string };
type Course = { id:number; title:string; published:boolean; status:"draft"|"published"|"archived" };
type Enrollment = { courseId:number; status:"active"|"completed"|"suspended"|"cancelled"; source:"admin"|"purchase" };

export default function StudentAccessModal({student,onClose}:{student:Student;onClose:()=>void}) {
  const [courses,setCourses]=useState<Course[]>([]),[enrollments,setEnrollments]=useState<Enrollment[]>([]),[message,setMessage]=useState("جاري تحميل الصلاحيات...");
  const load=useCallback(async()=>{
    const response=await fetch(`/api/admin/student-access?studentId=${student.id}`,{cache:"no-store"});
    const data=await response.json() as {courses?:Course[];enrollments?:Enrollment[];error?:string};
    if(!response.ok)throw new Error(data.error||"تعذر تحميل الصلاحيات");
    setCourses(data.courses??[]);setEnrollments(data.enrollments??[]);setMessage("");
  },[student.id]);
  useEffect(()=>{ // eslint-disable-next-line react-hooks/set-state-in-effect
    load().catch(error=>setMessage(error instanceof Error?error.message:"تعذر التحميل"));
  },[load]);

  async function toggle(courseId:number,active:boolean){
    if(!active&&!window.confirm("منحة مجانية بدون تحصيل؟ لتسجيل بيع مدفوع أكّد الإيصال من شاشة الطلبات."))return;
    setMessage("جاري تحديث الصلاحية...");
    const response=await fetch("/api/admin/student-access",{method:active?"DELETE":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({studentId:student.id,courseId,freeGrant:!active})});
    const data=await response.json() as {error?:string};
    if(!response.ok){setMessage(data.error||"تعذر تحديث الصلاحية");return;}
    await load();setMessage(active?"تم سحب صلاحية الكورس":"تم منح صلاحية الكورس");
  }
  const active=(id:number)=>enrollments.some(access=>access.courseId===id&&(access.status==="active"||access.status==="completed"));

  return <AccessibleModal onClose={onClose} labelledBy="student-access-title">
    <section className="student-access-dialog">
      <div className="modal-head"><div><small>اشتراكات الكورسات</small><h2 id="student-access-title">{student.fullName}</h2></div><button onClick={onClose} aria-label="إغلاق نافذة الصلاحيات">×</button></div>
      {message&&<div className="admin-message">{message}</div>}
      <div className="access-month-list">{courses.map(course=><article key={course.id}><header><div><b>{course.title}</b><small>{course.published?"منشور":"غير منشور"}</small></div><AccessButton active={active(course.id)} onClick={()=>toggle(course.id,active(course.id))}/></header></article>)}</div>
      {!courses.length&&<div className="student-empty"><p>لا توجد كورسات مضافة حاليًا.</p></div>}
    </section>
  </AccessibleModal>;
}

function AccessButton({active,onClick}:{active:boolean;onClick:()=>void}){return <button className={active?"access-revoke":"access-grant"} onClick={onClick}>{active?"سحب الصلاحية":"منحة مجانية"}</button>;}
