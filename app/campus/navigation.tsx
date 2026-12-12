"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export default function CampusNavigation({
  en,
  children,
}: {
  en: boolean;
  children: ReactNode;
}) {
  const drawer = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const title = en ? "Navigation" : "التنقل";
  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 961px)");
    const close = () => {
      if (desktop.matches) drawer.current?.close();
    };
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, [open]);
  return (
    <>
      <nav className="campus-desktop" aria-label={title}>
        {children}
      </nav>
      <button
        className="campus-toggle"
        type="button"
        aria-label={en ? "Open menu" : "فتح القائمة"}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          drawer.current?.showModal();
          setOpen(true);
        }}
      >
        <svg
          aria-hidden="true"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M3 5h18M3 12h18M3 19h18" />
        </svg>
      </button>
      <dialog
        ref={drawer}
        id={id}
        className="campus-drawer"
        aria-label={title}
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (
            event.target === event.currentTarget ||
            (event.target as Element).closest("a")
          )
            drawer.current?.close();
        }}
      >
        <div>
          <div className="campus-drawer-head">
            <strong>{en ? "Campus Ambassadors" : "سفراء المنصور"}</strong>
            <button
              type="button"
              aria-label={en ? "Close menu" : "إغلاق القائمة"}
              onClick={() => drawer.current?.close()}
            >
              ×
            </button>
          </div>
          <nav aria-label={title}>{children}</nav>
        </div>
      </dialog>
    </>
  );
}
