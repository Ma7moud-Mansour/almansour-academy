"use client";

import { useEffect } from "react";
export function ReturnFocus() {
  useEffect(() => {
    const anchor = window.location.hash.slice(1);
    if (!anchor.startsWith("person-")) return;
    let id: string;
    try {
      id = decodeURIComponent(anchor);
    } catch {
      return;
    }
    const frame = requestAnimationFrame(() =>
      document.getElementById(id)?.focus(),
    );
    return () => cancelAnimationFrame(frame);
  }, []);
  return null;
}
export default function FieldSelect(props: React.ComponentProps<"select">) {
  return (
    <select
      {...props}
      onChange={(event) => event.currentTarget.form?.requestSubmit()}
    />
  );
}
