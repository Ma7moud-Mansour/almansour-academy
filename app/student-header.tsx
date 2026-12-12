"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import BrandLogo from "./brand-logo";
import type { CurrentStudent } from "./student-session";

export default function StudentHeader({
  student,
}: {
  student: CurrentStudent;
}) {
  const [menu, setMenu] = useState(false);
  const pathname = usePathname();
  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);
  const firstName = student.fullName.trim().split(/\s+/)[0] || student.fullName;

  return (
    <header className="student-header">
      <nav className="container" aria-label="تنقل حساب الطالب">
        <Link
          href="/"
          className="student-header-brand"
          aria-label="منصة المنصور — الرئيسية"
          onClick={() => setMenu(false)}
        >
          <BrandLogo compact />
        </Link>

        <div className={`student-header-links${menu ? " open" : ""}`}>
          <Link href="/instructor" onClick={()=>setMenu(false)}>مساحة المحاضر</Link>
          <Link
            href="/courses"
            className={isActive("/courses") ? "active" : undefined}
            aria-current={isActive("/courses") ? "page" : undefined}
            onClick={() => setMenu(false)}
          >
            الكورسات
          </Link>
          <Link href="/instructors" onClick={()=>setMenu(false)}>محاضرونا</Link>
          <Link
            href="/dashboard"
            className={
              isActive("/dashboard") || isActive("/learn")
                ? "active"
                : undefined
            }
            aria-current={isActive("/dashboard") ? "page" : undefined}
            onClick={() => setMenu(false)}
          >
            كورساتي
          </Link>
          <Link
            href="/results"
            className={isActive("/results") ? "active" : undefined}
            aria-current={isActive("/results") ? "page" : undefined}
            onClick={() => setMenu(false)}
          >
            نتائجي
          </Link>
          <Link
            href="/ambassadors"
            className={
              isActive("/ambassadors") || isActive("/ambassador")
                ? "active"
                : undefined
            }
            onClick={() => setMenu(false)}
          >
            سفراء المنصور
          </Link>
          <Link
            href="/account"
            className={isActive("/account") ? "active" : undefined}
            aria-current={isActive("/account") ? "page" : undefined}
            onClick={() => setMenu(false)}
          >
            حسابي
          </Link>
          <span className="student-header-user">أهلاً، {firstName}</span>
          <form action="/api/auth/signout" method="post">
            <button type="submit">تسجيل الخروج</button>
          </form>
        </div>

        <button
          type="button"
          className="student-menu-btn"
          onClick={() => setMenu((v) => !v)}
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
