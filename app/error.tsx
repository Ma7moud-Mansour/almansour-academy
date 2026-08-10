"use client";
import Link from "next/link";
export default function ErrorPage({reset}:{error:Error&{digest?:string};reset:()=>void}){return <main className="status-page" dir="rtl"><span>!</span><h1>حصل خطأ غير متوقع</h1><p>جرّب تحميل الصفحة من جديد، ولو استمرت المشكلة تواصل مع إدارة المنصة.</p><div><button onClick={reset}>إعادة المحاولة</button><Link href="/">الرجوع للرئيسية</Link></div></main>;}
