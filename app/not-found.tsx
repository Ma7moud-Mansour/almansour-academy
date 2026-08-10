import Link from "next/link";
import SiteFooter from "./site-footer";
import SiteHeader from "./site-header";

export default function NotFound(){return <main dir="rtl"><SiteHeader student={null}/><section className="status-page"><span>404</span><h1>الصفحة دي مش موجودة</h1><p>ممكن يكون الرابط اتغيّر أو المحتوى لم يعد منشورًا.</p><div><Link href="/">الرجوع للرئيسية</Link><Link href="/courses">تصفح الكورسات</Link></div></section><SiteFooter/></main>;}
