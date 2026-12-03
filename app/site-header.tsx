"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import Brand from "./brand";

type Props = {
  student: { fullName: string } | null;
  showReviews?: boolean;
};

export default function SiteHeader({ student, showReviews = false }: Props) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const closeMenu = () => setOpen(false);
  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const firstName = student?.fullName.trim().split(/\s+/)[0] || student?.fullName;

  return (
    <header className="nav-wrap">
      <nav className="nav container" aria-label="التنقل الرئيسي">
        <Brand />
        <button
          ref={trigger}
          className="menu-btn"
          type="button"
          aria-label={open ? "إغلاق القائمة" : "فتح القائمة"}
          aria-expanded={open}
          aria-controls={menuId}
          onClick={() => setOpen((value) => !value)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={open ? "M6 6l12 12M18 6L6 18" : "M4 7h16M4 12h16M4 17h16"} />
          </svg>
        </button>
        <div id={menuId} className={open ? "nav-links open" : "nav-links"}>
          <Link href="/" onClick={closeMenu}>الرئيسية</Link>
          <Link href="/courses" onClick={closeMenu}>الكورسات</Link>
          <Link href="/#method" onClick={closeMenu}>نظام الدراسة</Link>
          {showReviews && <Link href="/#reviews" onClick={closeMenu}>آراء الطلاب</Link>}
          <Link href="/#faq" onClick={closeMenu}>الأسئلة الشائعة</Link>
          <div className="mobile-auth">
            {student ? (
              <>
                <Link href="/dashboard" onClick={closeMenu}>كورساتي</Link>
                <Link href="/account" onClick={closeMenu}>حسابي</Link>
                <form action="/api/auth/signout" method="post"><button type="submit">تسجيل الخروج</button></form>
              </>
            ) : (
              <>
                <Link href="/signin" onClick={closeMenu}>تسجيل الدخول</Link>
                <Link href="/signup" onClick={closeMenu}>إنشاء حساب</Link>
              </>
            )}
          </div>
        </div>
        <div className="auth-nav">
          {student ? (
            <>
              <Link href="/dashboard" className="student-greeting">أهلاً، {firstName} · كورساتي</Link>
              <form action="/api/auth/signout" method="post"><button className="signin-link" type="submit">تسجيل الخروج</button></form>
            </>
          ) : (
            <>
              <Link href="/signin" className="signin-link">تسجيل الدخول</Link>
              <Link href="/signup" className="nav-cta">إنشاء حساب <span aria-hidden="true">←</span></Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
