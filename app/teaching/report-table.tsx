import type { ReactNode } from "react";
import { ReportRow } from "./report-row";

type Row = Record<string, unknown>;
const primary: Record<string, string> = {
  people: "name status publication pending net balance",
  requests: "title instructor_name kind status created",
  students: "title enrollment progress status",
  sales: "receipt title verified status due refunded net",
  cash: "period due refunded net",
  courses: "title selling price orders net",
  promos: "code course enabled rate_discount fixed_discount uses cap",
  attribution: "promo_code course ambassador_id uses net earnings",
  terms: "teacher starts rate shared referral",
  wallet: "name period finalized reserved paid balance",
  lines: "receipt period course commission expenses earnings",
  payouts: "id name period amount status updated",
  expenses: "id period description amount scope approver",
  fees: "receipt amount reference created",
  closing: "period created overhead",
  legacy: "id title price status",
  audit: "action actor created",
  reconcile: "receipt period reference due refunded reconciliation",
  overview: "period due refunded net orders profit",
};
export function ReportTable({
  tab,
  admin,
  rows,
  render,
  title,
  actions,
  en,
}: {
  tab: string;
  admin: boolean;
  rows: Row[];
  render: (key: string, r: Row) => ReactNode;
  title: (k: string) => string;
  actions: (r: Row, expanded?: boolean) => ReactNode;
  en: boolean;
}) {
  if (!rows.length)
    return (
      <p className="campus-empty">
        {en ? "No matching records" : "لا توجد نتائج مطابقة"}
      </p>
    );
  const keys = Object.keys(rows[0]).filter(
    (k) => admin || !["teacher", "instructor_name", "profit"].includes(k),
  );
  const cols = (primary[tab] || "")
    .split(" ")
    .map((k) =>
      tab === "overview" && !admin && k === "profit" ? "earnings" : k,
    )
    .filter((k, i, all) => keys.includes(k) && all.indexOf(k) === i);
  const extra = keys.filter(
    (k) =>
      !cols.includes(k) &&
      !(tab === "requests" && ["previous", "proposal"].includes(k)),
  );
  const buttons = rows.map((r) => actions(r));
  const more = extra.length > 0 || buttons.some(Boolean);
  return (
    <div
      className="campus-table report-view"
      tabIndex={0}
      role="region"
      aria-label={en ? "Report records" : "سجلات التقرير"}
    >
      <table>
        <thead>
          <tr>
            {cols.map((k) => (
              <th key={k} scope="col">
                {title(k)}
              </th>
            ))}
            {more && <th scope="col">{en ? "Details" : "التفاصيل"}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <ReportRow
              more={more}
              count={cols.length + 1}
              label={String(
                r.name ||
                  r.title ||
                  r.code ||
                  r.reference ||
                  r.period ||
                  r.id ||
                  i + 1,
              )}
              en={en}
              review={tab === "requests"}
              key={[
                tab,
                r.id,
                r.receipt,
                r.course,
                r.period,
                r.teacher,
                r.status,
                r.version,
                i,
              ].join("-")}
            >
              <>{tab === "people" && buttons[i]}</>
              <>
                {cols.map((k) => (
                  <td key={k} data-label={title(k)}>
                    {render(k, r)}
                  </td>
                ))}
              </>
              <>
                {extra.length > 0 && (
                  <dl className="record-grid">
                    {extra.map((k) => (
                      <div key={k}>
                        <dt>{title(k)}</dt>
                        <dd>{render(k, r)}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {tab === "people" ? actions(r, true) : buttons[i]}
              </>
            </ReportRow>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Comparison({
  row,
  title,
  display,
  en,
}: {
  row: Row;
  title: (k: string) => string;
  display: (key: string, value: unknown) => string;
  en: boolean;
}) {
  const before = (row.previous ?? {}) as Row,
    after = (row.proposal ?? {}) as Row;
  function value(k: string, v: unknown, source: Row): ReactNode {
    if (v == null || v === "") return "—";
    if (k === "discount" && !source.fixed) return Number(v) / 100 + "%";
    if (Array.isArray(v))
      return (
        <ol>
          {v.map((obj, i) => (
            <li key={i}>
              {Object.entries(obj as Row)
                .filter(([key, x]) => key !== "id" && x != null && x !== "")
                .map(([key, x]) => (
                  <div key={key}>
                    {title(key)} · <bdi>{String(x)}</bdi>
                  </div>
                ))}
            </li>
          ))}
        </ol>
      );
    return <bdi>{display(k, v)}</bdi>;
  }
  return (
    <section className="request-diff">
      <h3>{en ? "Changes at submission" : "التغييرات وقت التقديم"}</h3>
      <p>
        {en ? "Changes take effect on approval." : "يسري التغيير فور الاعتماد."}
      </p>
      {Object.keys(after).map((k) => (
        <div
          key={k}
          className={
            JSON.stringify(before[k]) !== JSON.stringify(after[k])
              ? "different"
              : ""
          }
        >
          <strong>{title(k)}</strong>
          <div>
            <small>{en ? "Previous" : "السابق"}</small>
            {value(k, before[k], before)}
          </div>
          <div>
            <small>{en ? "Proposed" : "المقترح"}</small>
            {value(k, after[k], after)}
          </div>
          {k === "price" && before[k] != null && (
            <b>
              {en ? "Difference" : "الفرق"} ·{" "}
              {display(k, Number(after[k]) - Number(before[k]))}
            </b>
          )}
        </div>
      ))}
    </section>
  );
}
