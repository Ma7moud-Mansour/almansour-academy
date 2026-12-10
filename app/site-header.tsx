"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import BrandLogo from "./brand-logo";

type Student = { fullName: string } | null;

export default function SiteHeader({ student }: { student: Student }) {
  const [menu, setMenu] = useState(false);
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="nav-wrap">
      <nav className="nav container" aria-label="التنقل الرئيسي">
        <Link
          className="brand"
          href="/"
          aria-label="منصة المنصور — الرئيسية"
          onClick={() => setMenu(false)}
        >
          <BrandLogo />
        </Link>

        <div className={`nav-links${menu ? " open" : ""}`}>
          <Link
            href="/"
            className={isActive("/") ? "active" : undefined}
            aria-current={isActive("/") ? "page" : undefined}
            onClick={() => setMenu(false)}
          >
            الرئيسية
          </Link>
          <Link
            href="/courses"
            className={isActive("/courses") ? "active" : undefined}
            aria-current={isActive("/courses") ? "page" : undefined}
            onClick={() => setMenu(false)}
          >
            الكورسات
          </Link>
          <Link
            href="/ambassadors"
            className={isActive("/ambassadors") ? "active" : undefined}
            aria-current={isActive("/ambassadors") ? "page" : undefined}
            onClick={() => setMenu(false)}
          >
            سفراء المنصور
          </Link>
          <Link href="/#method" onClick={() => setMenu(false)}>
            نظام الدراسة
          </Link>
          <Link href="/#reviews" onClick={() => setMenu(false)}>
            آراء الطلاب
          </Link>
          <Link href="/#faq" onClick={() => setMenu(false)}>
            الأسئلة الشائعة
          </Link>

          <div className="mobile-auth">
            {student ? (
              <>
                <Link
                  href="/dashboard"
                  className="mobile-cta"
                  onClick={() => setMenu(false)}
                >
                  كورساتي
                </Link>
                <Link href="/account" onClick={() => setMenu(false)}>
                  حسابي
                </Link>
                <form action="/api/auth/signout" method="post">
                  <button type="submit">تسجيل الخروج</button>
                </form>
              </>
            ) : (
              <>
                <Link href="/signin" onClick={() => setMenu(false)}>
                  تسجيل الدخول
                </Link>
                <Link
                  href="/signup"
                  className="mobile-cta"
                  onClick={() => setMenu(false)}
                >
                  إنشاء حساب
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="auth-nav">
          {student ? (
            <>
              <Link href="/dashboard" className="student-greeting">
                أهلاً، {firstName(student.fullName)} · كورساتي
              </Link>
              <form action="/api/auth/signout" method="post">
                <button className="signin-link" type="submit">
                  تسجيل الخروج
                </button>
              </form>
            </>
          ) : (
            <>
              <Link href="/signin" className="signin-link">
                تسجيل الدخول
              </Link>
              <Link href="/signup" className="nav-cta">
                إنشاء حساب <span aria-hidden="true">←</span>
              </Link>
            </>
          )}
        </div>

        <button
          className="menu-btn"
          type="button"
          onClick={() => setMenu((value) => !value)}
          aria-label={menu ? "إغلاق القائمة" : "فتح القائمة"}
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
      </nav>
    </header>
  );
}

function firstName(fullName: string) {
  return fullName.trim().split(/\s+/)[0] || fullName;
}
