"use client";
import Link from "next/link";
export default function GlobalError({reset}:{error:Error&{digest?:string};reset:()=>void}){return <html lang="ar" dir="rtl"><body><main className="status-page"><span>!</span><h1>تعذر تشغيل المنصة مؤقتًا</h1><p>أعد المحاولة بعد لحظات.</p><div><button onClick={reset}>إعادة المحاولة</button><Link href="/">الرئيسية</Link></div></main></body></html>;}
