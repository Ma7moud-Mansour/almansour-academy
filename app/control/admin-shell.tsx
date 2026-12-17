"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AdminRole } from "../admin-auth";

type IconName =
  | "dashboard"
  | "students"
  | "ambassadors"
  | "recruitment"
  | "teaching"
  | "courses"
  | "assignments"
  | "quizzes"
  | "grading"
  | "announcements"
  | "reviews"
  | "content"
  | "team"
  | "audit"
  | "logout";
type NavItem = {
  href: string;
  label: string;
  icon: IconName;
  roles?: AdminRole[];
};
type NavGroup = { label: string; items: NavItem[] };

const managerRoles: AdminRole[] = ["super_admin", "admin"];
const graderRoles: AdminRole[] = ["super_admin", "admin", "instructor"];
const publicContentRoles: AdminRole[] = [
  "super_admin",
  "admin",
  "content_editor",
];

const navigation: NavGroup[] = [
  {
    label: "الرئيسية",
    items: [{ href: "/control", label: "نظرة عامة", icon: "dashboard" }],
  },
  {
    label: "إدارة التعلم",
    items: [
      {
        href: "/control/courses",
        label: "الكورسات والمحاضرات",
        icon: "courses",
      },
      { href: "/control/assignments", label: "الواجبات", icon: "assignments" },
      { href: "/control/quizzes", label: "الاختبارات", icon: "quizzes" },
      {
        href: "/control/grading",
        label: "التصحيح والنتائج",
        icon: "grading",
        roles: graderRoles,
      },
    ],
  },
  {
    label: "المحاضرون والمالية",
    items: [
      {
        href: "/control/teaching",
        label: "المحاضرون والتسويات",
        icon: "teaching",
        roles: ["super_admin"],
      },
    ],
  },
  {
    label: "السفراء والطلاب",
    items: [
      {
        href: "/control/students",
        label: "الطلاب والاشتراكات",
        icon: "students",
        roles: managerRoles,
      },
      {
        href: "/control/ambassadors",
        label: "برنامج السفراء",
        icon: "ambassadors",
        roles: managerRoles,
      },
      {
        href: "/control/ambassadors/applications",
        label: "طلبات توظيف السفراء",
        icon: "recruitment",
        roles: managerRoles,
      },
    ],
  },
  {
    label: "التواصل والموقع",
    items: [
      {
        href: "/control/announcements",
        label: "الإعلانات",
        icon: "announcements",
      },
      {
        href: "/control/reviews",
        label: "تقييمات الكورسات",
        icon: "reviews",
        roles: publicContentRoles,
      },
      {
        href: "/control/content",
        label: "محتوى الموقع",
        icon: "content",
        roles: publicContentRoles,
      },
    ],
  },
  {
    label: "الإدارة والرقابة",
    items: [
      {
        href: "/control/team",
        label: "فريق الإدارة",
        icon: "team",
        roles: ["super_admin"],
      },
      {
        href: "/control/audit",
        label: "سجل العمليات",
        icon: "audit",
        roles: managerRoles,
      },
    ],
  },
];

const roleLabels: Record<AdminRole, string> = {
  super_admin: "مدير المنصة",
  admin: "مسؤول إدارة",
  instructor: "محاضر",
  content_editor: "محرر محتوى",
};

export default function AdminShell({
  admin,
  children,
}: {
  admin: { fullName: string; email: string; role: AdminRole };
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === pathname;
  const setOpen = (next: boolean) => setOpenPath(next ? pathname : null);
  const sidebar = useRef<HTMLElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const mq = matchMedia("(max-width:900px)");
    const close = () => setOpenPath(null);
    mq.addEventListener("change", close);
    sidebar.current
      ?.querySelector<HTMLButtonElement>(".control-sidebar-close")
      ?.focus();
    const btn = trigger.current;
    return () => {
      document.body.style.overflow = previous;
      mq.removeEventListener("change", close);
      btn?.focus();
    };
  }, [open]);
  const visibleGroups = navigation
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => !item.roles || item.roles.includes(admin.role),
      ),
    }))
    .filter((group) => group.items.length);
  const allItems = visibleGroups.flatMap((group) => group.items);
  const current = [...allItems]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) =>
      item.href === "/control"
        ? pathname === item.href
        : pathname.startsWith(`${item.href}/`) || pathname === item.href,
    );
  const initials = admin.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("");

  return (
    <div className="control-shell" dir="rtl">
      <aside
        ref={sidebar}
        role={open ? "dialog" : undefined}
        aria-modal={open || undefined}
        aria-label="قائمة الإدارة"
        onKeyDown={(e) => {
          if (!open) return;
          if (e.key === "Escape") {
            setOpen(false);
            return;
          }
          if (e.key !== "Tab") return;
          const items = Array.from(
            e.currentTarget.querySelectorAll<HTMLElement>(
              "button:not([disabled]),a[href]",
            ),
          ).filter((x) => x.offsetWidth);
          if (e.shiftKey && e.target === items[0]) {
            e.preventDefault();
            items.at(-1)?.focus();
          } else if (!e.shiftKey && e.target === items.at(-1)) {
            e.preventDefault();
            items[0]?.focus();
          }
        }}
        id="control-sidebar"
        className={`control-sidebar${open ? " is-open" : ""}`}
      >
        <div className="control-brand-row">
          <Link
            href="/control"
            className="control-brand"
            onClick={() => setOpen(false)}
          >
            <span>م</span>
            <div>
              <b>المنصور</b>
              <small>نظام إدارة المنصة</small>
            </div>
          </Link>
          <button
            type="button"
            className="control-sidebar-close"
            onClick={() => setOpen(false)}
            aria-label="إغلاق القائمة"
          >
            ×
          </button>
        </div>

        <nav className="control-navigation" aria-label="أقسام لوحة التحكم">
          {visibleGroups.map((group) => (
            <section key={group.label}>
              <small>{group.label}</small>
              {group.items.map((item) => {
                const active = item === current;
                return (
                  <Link
                    prefetch={false}
                    key={item.href}
                    href={item.href}
                    className={active ? "active" : ""}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setOpen(false)}
                  >
                    <ControlIcon name={item.icon} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </section>
          ))}
        </nav>

        <div className="control-account">
          <span className="control-avatar">{initials || "م"}</span>
          <div>
            <b dir="auto">{admin.fullName}</b>
            <small>{roleLabels[admin.role]}</small>
          </div>
          <form action="/api/admin/signout" method="post">
            <button
              type="submit"
              title="تسجيل الخروج"
              aria-label="تسجيل الخروج"
            >
              <ControlIcon name="logout" />
            </button>
          </form>
        </div>
      </aside>

      <button
        type="button"
        aria-label="إغلاق القائمة"
        tabIndex={-1}
        aria-hidden="true"
        className={`control-overlay${open ? " is-open" : ""}`}
        onClick={() => setOpen(false)}
      />

      <section inert={open} className="control-workspace">
        <header className="control-topbar">
          <div className="control-topbar-title">
            <button
              type="button"
              ref={trigger}
              className="control-menu-button"
              onClick={() => setOpen(true)}
              aria-label="فتح القائمة"
              aria-controls="control-sidebar"
              aria-expanded={open}
            >
              <span />
              <span />
              <span />
            </button>
            <div className="control-breadcrumb">
              <Link href="/control">لوحة التحكم</Link>
              <span aria-hidden="true">/</span>
              <b>{current?.label ?? "الإدارة"}</b>
            </div>
          </div>
          <div className="control-topbar-actions">
            <span className="control-status">
              <i /> النظام يعمل
            </span>
            <Link href="/" target="_blank" rel="noopener noreferrer">
              عرض المنصة <span>↗</span>
            </Link>
          </div>
        </header>
        <main className="control-main">{children}</main>
      </section>
    </div>
  );
}

function ControlIcon({ name }: { name: IconName }) {
  const paths: Record<IconName, ReactNode> = {
    dashboard: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="2" />
        <rect x="14" y="3" width="7" height="7" rx="2" />
        <rect x="3" y="14" width="7" height="7" rx="2" />
        <rect x="14" y="14" width="7" height="7" rx="2" />
      </>
    ),
    students: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),
    ambassadors: (
      <>
        <circle cx="12" cy="8" r="5" />
        <path d="M8.5 12.8 7 21l5-2.5L17 21l-1.5-8.2" />
      </>
    ),
    recruitment: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="8.5" cy="7" r="4" />
        <path d="M20 8v6M23 11h-6" />
      </>
    ),
    teaching: (
      <>
        <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
        <path d="M6 12v5c3 2 9 2 12 0v-5" />
      </>
    ),
    courses: (
      <>
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
      </>
    ),
    assignments: (
      <>
        <path d="M9 11l3 3L22 4" />
        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
      </>
    ),
    quizzes: (
      <>
        <circle cx="12" cy="12" r="10" />
        <path d="M9.1 9a3 3 0 1 1 5.83 1c0 2-3 2-3 4" />
        <path d="M12 18h.01" />
      </>
    ),
    grading: (
      <>
        <path d="m3 17 2 2 4-4" />
        <path d="m3 7 2 2 4-4" />
        <path d="M13 6h8M13 12h8M13 18h8" />
      </>
    ),
    announcements: (
      <>
        <path d="m3 11 18-5v12L3 13v-2Z" />
        <path d="M11.6 15.4 13 21H8l-1.7-6.9" />
      </>
    ),
    reviews: (
      <>
        <path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2L5.8 21 7 14.2l-5-4.9 6.9-1L12 2Z" />
      </>
    ),
    content: (
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
        <path d="M14 2v6h6M8 13h8M8 17h8" />
      </>
    ),
    team: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
        <path d="M19 8h4M21 6v4" />
      </>
    ),
    audit: (
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
        <path d="M3 3v5h5M12 7v5l3 2" />
      </>
    ),
    logout: (
      <>
        <path d="M10 17l5-5-5-5M15 12H3" />
        <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
      </>
    ),
  };
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}
