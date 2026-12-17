"use client";
import { useState, useId, type ReactNode } from "react";
export function ReportRow({
  children: [link, actions],
  cells,
  details,
  defer,
  more,
  count,
  label,
  en,
  review,
}: {
  children: [ReactNode, ReactNode];
  cells: [string, ReactNode][];
  details: [string, ReactNode][];
  defer: boolean;
  more: boolean;
  count: number;
  label: string;
  en: boolean;
  review: boolean;
}) {
  // Mount bulky secondary controls on first use. Keep unsaved edits across collapse.
  const [mounted, setMounted] = useState(!defer);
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
        {cells.map(([label, value], i) => (
          <td key={i} data-label={label}>
            {value}
          </td>
        ))}
        {more && (
          <td className="record-links">
            {link}
            <button
              type="button"
              aria-label={caption + " · " + label}
              aria-controls={id}
              aria-expanded={open}
              onClick={() => {
                setMounted(true);
                setOpen(!open);
              }}
            >
              {caption} {open ? "−" : "+"}
            </button>
          </td>
        )}
      </tr>
      {more && (
        <tr hidden={!open} className="report-detail" id={id}>
          <td colSpan={count}>
            {mounted && (
              <>
                {details.length > 0 && (
                  <dl className="record-grid">
                    {details.map(([label, value], i) => (
                      <div key={i}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {actions}
              </>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
