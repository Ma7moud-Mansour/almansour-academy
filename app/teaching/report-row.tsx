"use client";
import { useState, useId, type ReactNode } from "react";
export function ReportRow({
  children: [link, cells, details],
  more,
  count,
  label,
  en,
  review,
}: {
  children: [ReactNode, ReactNode, ReactNode];
  more: boolean;
  count: number;
  label: string;
  en: boolean;
  review: boolean;
}) {
  const [open, setOpen] = useState(false),
    id = useId();
  const caption = review
    ? en
      ? "Review changes"
      : "مراجعة التغييرات"
    : en
      ? "Details"
      : "التفاصيل";
  return (
    <>
      <tr className="report-entry">
        {cells}
        {more && (
          <td className="record-links">
            {link}
            <button
              type="button"
              aria-label={caption + " · " + label}
              aria-controls={id}
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              {caption} {open ? "−" : "+"}
            </button>
          </td>
        )}
      </tr>
      {more && (
        <tr hidden={!open} className="report-detail" id={id}>
          <td colSpan={count}>{details}</td>
        </tr>
      )}
    </>
  );
}
