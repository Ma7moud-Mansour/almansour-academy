"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { calculatePrice, formatEgp } from "./pricing";

const Icon = ({ name }: { name: string }) => {
  const paths: Record<string, React.ReactNode> = {
    play: <><circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4Z"/></>,
    code: <><path d="m8 9-4 3 4 3M16 9l4 3-4 3M14 5l-4 14"/></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
    arrow: <path d="M5 12h14m-6-6 6 6-6 6"/>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z"/>,
    menu: <><path d="M4 7h16M4 12h16M4 17h16"/></>,
    close: <><path d="m6 6 12 12M18 6 6 18"/></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
};

type PublicCourse = { id:number; title:string; slug:string; description:string; categoryName:string|null; tag:string; level:string; pricePiasters:number; discountType:"percentage"|"fixed"|null; discountValue:number; discountStartsAt:Date|string|null; discountEndsAt:Date|string|null; lessonCount:number; totalDurationMinutes:number };

const fallbackFaqs = [
  ["هل الكورسات مناسبة لو أنا لسه مبتدئ؟", "أيوه، كل كورس موضح مستواه ومتطلباته، والمحتوى بيبدأ معاك من الأساس قبل التطبيق العملي."],
  ["المحاضرات بتكون لايف ولا مسجلة؟", "نوع كل محاضرة بيكون موضح داخل الكورس؛ وقد تكون فيديو مسجلًا أو محتوى مقروءًا أو بثًا مباشرًا حسب خطة الكورس."],
  ["هل فيه متابعة للواجبات؟", "الكورسات التي تحتوي على واجبات أو اختبارات تعرضها داخل صفحة التعلم، وتقدر تتابع محاولاتك ونتائجك من حسابك."],
];

type CurrentStudent = { id: number; fullName: string; email: string };

type Props = {
  courses: PublicCourse[];
  faqs: { question: string; answer: string }[];
  testimonials: { studentName: string; studentLevel: string; quote: string }[];
  student: CurrentStudent | null;
};

export default function HomeClient({ courses, faqs: faqRows, testimonials: testimonialRows, student }: Props) {
  const [menu, setMenu] = useState(false);
  const [faq, setFaq] = useState(0);
  const faqs = faqRows.length ? faqRows.map((item) => [item.question, item.answer]) : fallbackFaqs;
  const testimonials = testimonialRows;
  const go = (id: string) => { document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }); setMenu(false); };

  return (
    <main dir="rtl">
      <header className="nav-wrap">
        <nav className="nav container" aria-label="التنقل الرئيسي">
          <button className="brand" onClick={() => go("home")} aria-label="الرئيسية">
            <Image className="brand-logo" src="/almansour-logo.webp" alt="المنصور أكاديمية البرمجة" width={190} height={52} priority />
          </button>
          <div className={`nav-links ${menu ? "open" : ""}`}>
            <button onClick={() => go("home")}>الرئيسية</button><Link href="/courses" onClick={()=>setMenu(false)}>الكورسات</Link><Link href="/ambassadors" onClick={()=>setMenu(false)}>سفراء المنصور</Link><button onClick={() => go("method")}>نظام الدراسة</button><button onClick={() => go("reviews")}>آراء الطلاب</button><button onClick={() => go("faq")}>الأسئلة الشائعة</button><div className="mobile-auth">{student ? <><Link href="/dashboard">كورساتي</Link><form action="/api/auth/signout" method="post"><button type="submit">تسجيل الخروج</button></form></> : <><Link href="/signin">تسجيل الدخول</Link><Link href="/signup">إنشاء حساب</Link></>}</div>
          </div>
          <div className="auth-nav">{student ? <><Link href="/dashboard" className="student-greeting">أهلاً، {firstName(student.fullName)} · كورساتي</Link><form action="/api/auth/signout" method="post"><button className="signin-link" type="submit">تسجيل الخروج</button></form></> : <><Link href="/signin" className="signin-link">تسجيل الدخول</Link><Link href="/signup" className="nav-cta">إنشاء حساب <Icon name="arrow" /></Link></>}</div>
          <button className="menu-btn" onClick={() => setMenu(!menu)} aria-label="فتح القائمة"><Icon name={menu ? "close" : "menu"} /></button>
        </nav>
      </header>

      <section className="hero" id="home">
        <div className="hero-grid container">
          <div className="hero-copy">
            <p className="eyebrow">كورسات عملية لطلاب الجامعات</p>
            <h1>البرمجة مش مادة <em>البرمجة طريقة تفكير.</em></h1>
            <p>طور مهاراتك في البرمجة والذكاء الاصطناعي بأسلوب بسيط وعملي، من خلال كورسات متدرجة مصممة لتناسب طالب الجامعة.</p>
            <div className="hero-actions"><Link className="primary" href="/courses">استكشف الكورسات <Icon name="arrow"/></Link><button className="watch" onClick={() => go("method")}><span><Icon name="play"/></span> اكتشف نظامنا</button></div>
            <div className="trust"><div className="avatars"><span>Py</span><span>AI</span><span>JS</span><span>+</span></div><div><b>مسارات عملية</b><small>من الأساس لحد التطبيق</small></div><div className="rating"><Icon name="star"/><b>تقدم محفوظ</b></div></div>
          </div>
          <div className="hero-visual" aria-label="تجربة تعلم البرمجة">
            <div className="orange-shape"></div><div className="dot-grid">•••<br/>•••<br/>•••</div>
            <div className="code-window"><div className="window-top"><i/><i/><i/><span>first_program.py</span></div><pre><span>01</span> <b>def</b> <em>start_journey</em>():{`\n`}<span>02</span>   dream = <q>&quot;مبرمج&quot;</q>{`\n`}<span>03</span>   effort = <q>&quot;كل يوم&quot;</q>{`\n`}<span>04</span>   <b>return</b> dream + effort{`\n\n`}<span>06</span> start_journey()<i className="cursor"/></pre><div className="output"><span>✓</span> أنت جاهز تبدأ!</div></div>
            <div className="float-card card-one"><span><Icon name="code"/></span><div><b>تعلم بالتطبيق</b><small>مش مجرد مشاهدة</small></div></div>
            <div className="float-card card-two"><span><Icon name="users"/></span><div><b>متابعة مستمرة</b><small>إنت مش لوحدك</small></div></div>
          </div>
        </div>
        <div className="hero-strip"><div className="container"><span><Icon name="check"/>شرح بسيط وواضح</span><span><Icon name="check"/>تطبيقات ومشروعات</span><span><Icon name="check"/>متابعة وواجبات</span><span><Icon name="check"/>محتوى متاح 24/7</span></div></div>
      </section>

      <section className="section courses" id="courses"><div className="container"><div className="section-head"><div><span className="kicker">اختار مسارك</span><h2>كورسات عملية <em>لهدف واضح</em></h2></div><p>كل كورس متقسم لوحدات ومحاضرات، ومعاه واجبات واختبارات ومتابعة حقيقية لتقدمك.</p></div><div className="course-grid">{courses.slice(0,6).map((course,i)=>{const price=calculatePrice(course);return <article className="course-card" key={course.id}><div className={`course-icon c${i%3}`}>{String(i+1).padStart(2,"0")}</div><span className="course-tag">{course.categoryName||course.tag||course.level}</span><h3>{course.title}</h3><p>{course.description}</p><div className="course-meta"><span><Icon name="play"/>{course.lessonCount} محاضرة</span><span><Icon name="clock"/>{price.discountActive?<> <s>{formatEgp(price.originalPrice)}</s> {formatEgp(price.finalPrice)}</>:formatEgp(price.originalPrice)}</span></div><Link className="course-details-link" href={`/courses/${course.slug}`}>اعرف التفاصيل <Icon name="arrow"/></Link></article>})}{!courses.length&&<div className="student-empty"><h3>سيتم نشر الكورسات قريبًا</h3></div>}</div><div className="all-courses-link"><Link href="/courses">عرض كل الكورسات</Link></div></div></section>

      <section className="section method" id="method"><div className="container method-grid"><div className="method-copy"><span className="kicker">نظام المنصور</span><h2>من أول شرح لحد ما<br/><em>تكتب الكود بنفسك</em></h2><p>مش بنحفظك إجابات. بنبني معاك الأساس، وبعدها نخليك تجرب وتغلط وتفهم لحد ما توصل للحل بنفسك.</p><div className="steps">{[["01","افهم الفكرة","شرح مبسط بأمثلة من الواقع"],["02","شوف التطبيق","حل مباشر خطوة بخطوة"],["03","جرّب بنفسك","واجبات وتدريبات متدرجة"],["04","تابع تقدمك","نتائج واضحة ومحاولات محفوظة"]].map(x=><div className="step" key={x[0]}><b>{x[0]}</b><div><h3>{x[1]}</h3><p>{x[2]}</p></div></div>)}</div></div><div className="method-panel"><div className="lesson-head"><span>درس اليوم</span><b>أساسيات الـ Python</b></div><div className="video-box"><button aria-label="تشغيل الدرس"><Icon name="play"/></button><span>08:42</span></div><div className="progress-label"><b>تقدمك في المسار</b><span>68%</span></div><div className="progress"><i/></div><div className="next"><span><Icon name="check"/></span><div><b>تقدمك بيتسجل تلقائيًا</b><small>كمّل باقي المحاضرات وراجع نتائجك من حسابك</small></div></div></div></div></section>

      <section className="section reviews" id="reviews"><div className="container"><div className="section-head centered"><div><span className="kicker">تجارب حقيقية</span><h2>طلابنا بيقولوا إيه؟</h2></div></div>{testimonials.length?<div className="review-grid">{testimonials.map((r,i)=><article className="review-card" key={`${r.studentName}-${i}`}><div className="stars">★★★★★</div><p>“{r.quote}”</p><div className="student"><span>{r.studentName[0]}</span><div><b>{r.studentName}</b><small>{r.studentLevel}</small></div><em>0{i+1}</em></div></article>)}</div>:<div className="student-empty"><h3>آراء الطلاب هتظهر هنا قريبًا</h3><p>لا ننشر إلا تجارب أضافتها الإدارة بعد التأكد منها.</p></div>}</div></section>

      <section className="section faq" id="faq"><div className="container faq-grid"><div><span className="kicker">قبل ما تبدأ</span><h2>أسئلة بتتكرر<br/><em>وإجاباتها</em></h2><p>لو عندك سؤال تاني، كلمنا وإحنا هنرد عليك ونساعدك تختار البداية المناسبة.</p></div><div className="accordion">{faqs.map((x,i)=><div className={`faq-item ${faq===i?"active":""}`} key={x[0]}><button onClick={()=>setFaq(faq===i?-1:i)} aria-expanded={faq===i}><b>{x[0]}</b><span>{faq===i?"−":"+"}</span></button>{faq===i&&<p>{x[1]}</p>}</div>)}</div></div></section>

      <section className="cta-section" id="join"><div className="container cta-box"><div><span>جاهز تبدأ؟</span><h2>مستقبلك في البرمجة<br/>يبدأ من هنا.</h2><p>احجز مكانك دلوقتي وابدأ رحلة حقيقية من الفهم للتطبيق.</p></div><div className="cta-actions"><a href="tel:01099602388" className="cta-white">01099602388 <small>للحجز والاستفسار</small></a><a href="https://wa.me/201099602388" target="_blank" rel="noreferrer" className="cta-outline">تواصل واتساب <Icon name="arrow"/></a></div></div></section>

      <footer><div className="container footer-grid"><div className="footer-brand"><div className="brand"><span className="brand-mark">م</span><span><b>المنصور</b><small>منصة تعليمية</small></span></div><p>كورسات عملية لطلاب الجامعات بأسلوب بسيط، منظم، وقابل للتطبيق.</p></div><div><h4>روابط سريعة</h4><Link href="/courses">الكورسات</Link><button onClick={()=>go("method")}>نظام الدراسة</button><button onClick={()=>go("faq")}>الأسئلة الشائعة</button><Link href="/terms">شروط الاستخدام</Link><Link href="/privacy">سياسة الخصوصية</Link></div><div><h4>تواصل معنا</h4><a href="tel:01099602388">01099602388</a><a href="https://wa.me/201099602388" target="_blank" rel="noopener noreferrer">WhatsApp</a></div></div><div className="copyright container">© 2026 منصة المنصور — كل الحقوق محفوظة <span>تعلم بخطوات واضحة ونتائج قابلة للقياس</span></div></footer>
    </main>
  );
}

const firstName = (fullName: string) => fullName.trim().split(/\s+/)[0] || fullName;
