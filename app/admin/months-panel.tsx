"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { calculatePrice, formatEgp } from "../pricing";

type Month = { id:number; academicYear:"first"|"second"; monthNumber:number; title:string; description:string; thumbnailUrl:string|null; pricePiasters:number; discountType:"percentage"|"fixed"|null; discountValue:number; discountStartsAt:string|null; discountEndsAt:string|null; sortOrder:number; published:boolean };
type Lecture = { id:number; monthId:number; title:string; description:string; content:string|null; videoUrl:string|null; attachmentUrl:string|null; durationMinutes:number; pricePiasters:number; discountType:"percentage"|"fixed"|null; discountValue:number; discountStartsAt:string|null; discountEndsAt:string|null; individualPurchaseEnabled:boolean; preview:boolean; sortOrder:number; published:boolean };
type Editing = { resource:"month"; item?:Month } | { resource:"lecture"; monthId:number; item?:Lecture };

export default function MonthsPanel() {
  const [months,setMonths]=useState<Month[]>([]);
  const [lectures,setLectures]=useState<Lecture[]>([]);
  const [editing,setEditing]=useState<Editing|null>(null);
  const [message,setMessage]=useState("جاري تحميل الشهور...");
  const load=useCallback(async()=>{
    const response=await fetch("/api/admin/months",{cache:"no-store"});
    const data=await response.json() as {months?:Month[];lectures?:Lecture[];error?:string};
    if(!response.ok) throw new Error(data.error||"تعذر تحميل الشهور");
    setMonths(data.months??[]);setLectures(data.lectures??[]);setMessage("");
  },[]);
  useEffect(()=>{ // eslint-disable-next-line react-hooks/set-state-in-effect
    load().catch((error)=>setMessage(error instanceof Error?error.message:"تعذر التحميل"));
  },[load]);

  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!editing)return;
    const raw=Object.fromEntries(new FormData(event.currentTarget));
    const payload={...raw,resource:editing.resource,id:editing.item?.id,monthId:editing.resource==="lecture"?editing.monthId:undefined,published:raw.published==="on",preview:raw.preview==="on",individualPurchaseEnabled:raw.individualPurchaseEnabled==="on"};
    const response=await fetch("/api/admin/months",{method:editing.item?"PUT":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
    const data=await response.json() as {error?:string};
    if(!response.ok){setMessage(data.error||"تعذر الحفظ");return;}
    setEditing(null);await load();setMessage("تم الحفظ بنجاح");
  }
  async function remove(resource:"month"|"lecture",id:number){
    if(!confirm(resource==="month"?"حذف الشهر سيحذف محاضراته. هل أنت متأكد؟":"هل أنت متأكد من حذف المحاضرة؟"))return;
    const response=await fetch("/api/admin/months",{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({resource,id})});
    if(!response.ok){setMessage("تعذر الحذف");return;}await load();
  }

  return <section className="admin-section months-admin" id="months">
    {message&&<div className="admin-message">{message}</div>}
    <div className="admin-section-head"><div><small>{months.length} شهر</small><h2>الشهور والمحاضرات</h2></div><button onClick={()=>setEditing({resource:"month"})}>+ إضافة شهر</button></div>
    <div className="month-admin-list">{months.map(month=>{
      const monthLectures=lectures.filter(lecture=>lecture.monthId===month.id);
      return <article className="month-admin-card" key={month.id}>
        <header><Status published={month.published}/><Summary title={month.title} detail={`${month.academicYear==="first"?"أولى ثانوي":"تانية ثانوي"} · الشهر ${month.monthNumber} · ${price(month)}`}/><Actions edit={()=>setEditing({resource:"month",item:month})} remove={()=>remove("month",month.id)}/></header>
        <div className="lecture-admin-list">
          {monthLectures.map(lecture=><div className="lecture-admin-row" key={lecture.id}><Status published={lecture.published}/><Summary title={lecture.title} detail={`${lecture.durationMinutes} دقيقة · ${lecture.preview?"معاينة مجانية":price(lecture)}`}/><Actions edit={()=>setEditing({resource:"lecture",monthId:month.id,item:lecture})} remove={()=>remove("lecture",lecture.id)}/></div>)}
          {!monthLectures.length&&<p className="empty-admin-row">لا توجد محاضرات داخل هذا الشهر.</p>}
          <button className="add-lecture-button" onClick={()=>setEditing({resource:"lecture",monthId:month.id})}>+ إضافة محاضرة</button>
        </div>
      </article>;
    })}</div>
    {editing&&<div className="admin-modal" onMouseDown={event=>event.target===event.currentTarget&&setEditing(null)}><form className="content-builder-form" onSubmit={save}>
      <div className="modal-head"><h2>{editing.item?"تعديل":"إضافة"} {editing.resource==="month"?"شهر":"محاضرة"}</h2><button type="button" onClick={()=>setEditing(null)}>×</button></div>
      {editing.resource==="month"?<MonthFields item={editing.item}/>:<LectureFields item={editing.item}/>}
      <button className="save-button" type="submit">حفظ التغييرات</button>
    </form></div>}
  </section>;
}

function MonthFields({item}:{item?:Month}){return <>
  <label>الاسم<input name="title" defaultValue={item?.title??""} required/></label>
  <label>السنة<select name="academicYear" defaultValue={item?.academicYear??"first"}><option value="first">أولى ثانوي</option><option value="second">تانية ثانوي</option></select></label>
  <label>رقم الشهر<input name="monthNumber" type="number" min="1" defaultValue={item?.monthNumber??1} required/></label>
  <label>السعر بالجنيه<input name="price" type="number" min="0" step=".01" defaultValue={(item?.pricePiasters??0)/100}/></label>
  <label className="wide-field">الوصف<textarea name="description" defaultValue={item?.description??""} required/></label>
  <label className="wide-field">رابط الصورة<input name="thumbnailUrl" type="url" defaultValue={item?.thumbnailUrl??""}/></label>
  <DiscountFields item={item}/>
  <label>الترتيب<input name="sortOrder" type="number" min="0" defaultValue={item?.sortOrder??0}/></label>
  <label className="publish-check"><input name="published" type="checkbox" defaultChecked={item?.published??false}/> منشور للطلاب</label>
</>}
function LectureFields({item}:{item?:Lecture}){return <>
  <label>الاسم<input name="title" defaultValue={item?.title??""} required/></label>
  <label>المدة بالدقائق<input name="durationMinutes" type="number" min="0" defaultValue={item?.durationMinutes??0}/></label>
  <label>السعر المنفرد بالجنيه<input name="price" type="number" min="0" step=".01" defaultValue={(item?.pricePiasters??0)/100}/></label>
  <label>الترتيب<input name="sortOrder" type="number" min="0" defaultValue={item?.sortOrder??0}/></label>
  <label className="wide-field">الوصف<textarea name="description" defaultValue={item?.description??""} required/></label>
  <label className="wide-field">المحتوى<textarea name="content" defaultValue={item?.content??""}/></label>
  <label className="wide-field">رابط الفيديو<input name="videoUrl" type="url" defaultValue={item?.videoUrl??""}/></label>
  <label className="wide-field">رابط المرفقات<input name="attachmentUrl" type="url" defaultValue={item?.attachmentUrl??""}/></label>
  <DiscountFields item={item}/>
  <div className="form-row wide-field"><label className="publish-check"><input name="individualPurchaseEnabled" type="checkbox" defaultChecked={item?.individualPurchaseEnabled??true}/> شراء منفرد</label><label className="publish-check"><input name="preview" type="checkbox" defaultChecked={item?.preview??false}/> معاينة مجانية</label><label className="publish-check"><input name="published" type="checkbox" defaultChecked={item?.published??false}/> منشورة</label></div>
</>}
function DiscountFields({item}:{item?:Month|Lecture}){return <>
  <label>نوع الخصم<select name="discountType" defaultValue={item?.discountType??""}><option value="">بدون خصم</option><option value="percentage">نسبة مئوية</option><option value="fixed">مبلغ ثابت</option></select></label>
  <label>قيمة الخصم<input name="discountValue" type="number" min="0" step=".01" defaultValue={item?.discountType==="fixed"?item.discountValue/100:item?.discountValue??0}/></label>
  <label>بداية الخصم<input name="discountStartsAt" type="datetime-local" defaultValue={dateValue(item?.discountStartsAt)}/></label>
  <label>نهاية الخصم<input name="discountEndsAt" type="datetime-local" defaultValue={dateValue(item?.discountEndsAt)}/></label>
</>}
function Status({published}:{published:boolean}){return <div className={published?"status live":"status"}>{published?"منشور":"مسودة"}</div>}
function Summary({title,detail}:{title:string;detail:string}){return <div className="admin-item-copy"><b>{title}</b><p>{detail}</p></div>}
function Actions({edit,remove}:{edit:()=>void;remove:()=>void}){return <div className="admin-actions"><button onClick={edit}>تعديل</button><button className="danger" onClick={remove}>حذف</button></div>}
function price(item:Month|Lecture){const value=calculatePrice(item);return value.discountActive?`${formatEgp(value.finalPrice)} بدلًا من ${formatEgp(value.originalPrice)}`:formatEgp(value.finalPrice)}
function dateValue(value?:string|null){if(!value)return"";const date=new Date(value);return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16)}
