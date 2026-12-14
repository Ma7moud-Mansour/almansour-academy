"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useRef, useEffect } from "react";
import BrandLogo from "./brand-logo";

type Student = { fullName: string } | null;

export default function SiteHeader({
  student,
  en = false,
}: {
  student: Student;
  en?: boolean;
}) {
  const [menu, setMenu] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const links = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    links.current?.querySelector("a")?.focus();
    function close(e: PointerEvent) {
      if (
        !links.current?.contains(e.target as Node) &&
        !toggle.current?.contains(e.target as Node)
      )
        setMenu(false);
    }
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menu]);
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="nav-wrap">
      <nav
        onBlur={(e) => {
          if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
            setMenu(false);
        }}
        onKeyDown={(e) => {
          if (menu && e.key === "Escape") {
            setMenu(false);
            toggle.current?.focus();
          }
        }}
        className="nav container"
        aria-label={en ? "Main navigation" : "التنقل الرئيسي"}
      >
        <Link className="brand" href="/" onClick={() => setMenu(false)}>
          <BrandLogo />
        </Link>

        <button
          className="menu-btn"
          type="button"
          onClick={() => setMenu((value) => !value)}
          aria-label={
            en
              ? menu
                ? "Close menu"
                : "Open menu"
              : menu
                ? "إغلاق القائمة"
                : "فتح القائمة"
          }
          ref={toggle}
          aria-controls="site-links"
          aria-expanded={menu}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {menu ? (
              <path d="m6 6 12 12M18 6 6 18" />
            ) : (
              <path d="M4 7h16M4 12h16M4 17h16" />
            )}
          </svg>
        </button>
        <div
          ref={links}
          id="site-links"
          className={`nav-links${menu ? " open" : ""}`}
        >
          <Link
            href="/"
            className={isActive("/") ? "active" : undefined}
            aria-current={isActive("/") ? "page" : undefined}
            onClick={() => setMenu(false)}
          >
            {en ? "Home" : "الرئيسية"}
          </Link>
          <Link
            href="/courses"
            className={isActive("/courses") ? "active" : undefined}
            aria-current={isActive("/courses") ? "page" : undefined}
            onClick={() => setMenu(false)}
          >
            {en ? "Courses" : "الكورسات"}
          </Link>
          <Link
            href={en ? "/instructors?lang=en" : "/instructors"}
            className={isActive("/instructors") ? "active" : undefined}
            aria-current={isActive("/instructors") ? "page" : undefined}
            onClick={() => setMenu(false)}
          >
            {en ? "Instructors" : "محاضرونا"}
          </Link>
          <Link
            href="/ambassadors"
            className={isActive("/ambassadors") ? "active" : undefined}
            aria-current={isActive("/ambassadors") ? "page" : undefined}
            onClick={() => setMenu(false)}
          >
            {en ? "Ambassadors" : "سفراء المنصور"}
          </Link>
          <Link href="/#method" onClick={() => setMenu(false)}>
            {en ? "How it works" : "نظام الدراسة"}
          </Link>
          <Link href="/#reviews" onClick={() => setMenu(false)}>
            {en ? "Reviews" : "آراء الطلاب"}
          </Link>
          <Link href="/#faq" onClick={() => setMenu(false)}>
            {en ? "FAQ" : "الأسئلة الشائعة"}
          </Link>

          <div className="mobile-auth">
            {student ? (
              <>
                <Link
                  href="/dashboard"
                  className="mobile-cta"
                  onClick={() => setMenu(false)}
                >
                  {en ? "My courses" : "كورساتي"}
                </Link>
                <Link href="/account" onClick={() => setMenu(false)}>
                  {en ? "Account" : "حسابي"}
                </Link>
                <form action="/api/auth/signout" method="post">
                  <button type="submit">
                    {en ? "Sign out" : "تسجيل الخروج"}
                  </button>
                </form>
              </>
            ) : (
              <>
                <Link href="/signin" onClick={() => setMenu(false)}>
                  {en ? "Sign in" : "تسجيل الدخول"}
                </Link>
                <Link
                  href="/signup"
                  className="mobile-cta"
                  onClick={() => setMenu(false)}
                >
                  {en ? "Sign up" : "إنشاء حساب"}
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="auth-nav">
          {student ? (
            <>
              <Link href="/dashboard" className="student-greeting">
                {en ? "Hello," : "أهلاً،"} {firstName(student.fullName)} ·{" "}
                {en ? "My courses" : "كورساتي"}
              </Link>
              <form action="/api/auth/signout" method="post">
                <button className="signin-link" type="submit">
                  {en ? "Sign out" : "تسجيل الخروج"}
                </button>
              </form>
            </>
          ) : (
            <>
              <Link href="/signin" className="signin-link">
                {en ? "Sign in" : "تسجيل الدخول"}
              </Link>
              <Link href="/signup" className="nav-cta">
                {en ? "Sign up" : "إنشاء حساب"}{" "}
                <span aria-hidden="true">←</span>
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}

function firstName(fullName: string) {
  return fullName.trim().split(/\s+/)[0] || fullName;
}
