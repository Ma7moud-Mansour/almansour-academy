"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useRef, useEffect } from "react";
import BrandLogo from "./brand-logo";
import type { CurrentStudent } from "./student-session";

export default function StudentHeader({
  student,
}: {
  student: CurrentStudent;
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
    pathname === href || pathname.startsWith(`${href}/`);
  const firstName = student.fullName.trim().split(/\s+/)[0] || student.fullName;

  return (
    <header className="student-header">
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
        className="container"
        aria-label="تنقل حساب الطالب"
      >
        <Link
          href="/"
          className="student-header-brand"
          onClick={() => setMenu(false)}
        >
          <BrandLogo compact />
        </Link>

        <button
          type="button"
          className="student-menu-btn"
          onClick={() => setMenu((v) => !v)}
          aria-label={menu ? "إغلاق القائمة" : "فتح القائمة"}
          ref={toggle}
          aria-controls="student-links"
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
          id="student-links"
          className={`student-header-links${menu ? " open" : ""}`}
        >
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
          {student.teaches && (
            <Link href="/instructor" onClick={() => setMenu(false)}>
              مساحة المحاضر
            </Link>
          )}
          <Link
            href="/courses"
            className={isActive("/courses") ? "active" : undefined}
            aria-current={isActive("/courses") ? "page" : undefined}
            onClick={() => setMenu(false)}
          >
            الكورسات
          </Link>
          <Link href="/instructors" onClick={() => setMenu(false)}>
            محاضرونا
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
      </nav>
    </header>
  );
}
