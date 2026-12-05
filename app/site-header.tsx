"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

type Student = { fullName:string } | null;

export default function SiteHeader({student}:{student:Student}){
  const [menu,setMenu]=useState(false);
  return <header className="nav-wrap"><nav className="nav container" aria-label="التنقل الرئيسي">
    <Link className="brand" href="/" aria-label="الرئيسية"><Image className="brand-logo" src="/almansour-logo.webp" alt="منصة المنصور" width={190} height={52} priority/></Link>
    <div className={`nav-links ${menu?"open":""}`}><Link href="/" onClick={()=>setMenu(false)}>الرئيسية</Link><Link href="/courses" onClick={()=>setMenu(false)}>الكورسات</Link><Link href="/ambassadors" onClick={()=>setMenu(false)}>سفراء المنصور</Link><Link href="/#method" onClick={()=>setMenu(false)}>نظام الدراسة</Link><Link href="/#reviews" onClick={()=>setMenu(false)}>آراء الطلاب</Link><Link href="/#faq" onClick={()=>setMenu(false)}>الأسئلة الشائعة</Link><div className="mobile-auth">{student?<><Link href="/dashboard">كورساتي</Link><Link href="/account">حسابي</Link><form action="/api/auth/signout" method="post"><button type="submit">تسجيل الخروج</button></form></>:<><Link href="/signin">تسجيل الدخول</Link><Link href="/signup">إنشاء حساب</Link></>}</div></div>
    <div className="auth-nav">{student?<><Link href="/dashboard" className="student-greeting">أهلاً، {firstName(student.fullName)} · كورساتي</Link><form action="/api/auth/signout" method="post"><button className="signin-link" type="submit">تسجيل الخروج</button></form></>:<><Link href="/signin" className="signin-link">تسجيل الدخول</Link><Link href="/signup" className="nav-cta">إنشاء حساب <span aria-hidden="true">←</span></Link></>}</div>
    <button className="menu-btn" type="button" onClick={()=>setMenu(value=>!value)} aria-label={menu?"إغلاق القائمة":"فتح القائمة"} aria-expanded={menu}><span aria-hidden="true">{menu?"×":"☰"}</span></button>
  </nav></header>;
}

function firstName(fullName:string){return fullName.trim().split(/\s+/)[0]||fullName;}
