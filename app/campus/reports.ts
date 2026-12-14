import type { Sql } from "postgres";
import { integer, requireValue } from "./rules.ts";
export type Filters = {
  course: number | null;
  semester: number | null;
  status: string;
  from: string | null;
  to: string | null;
  page: number;
  period: string;
};
export function filters(q: URLSearchParams): Filters {
  const date = (s: string | null) => {
    if (!s) return null;
    requireValue(
      /^\d{4}-\d{2}-\d{2}$/.test(s) &&
        Number.isFinite(Date.parse(s)) &&
        new Date(s).toISOString().slice(0, 10) === s,
      "Invalid date.",
    );
    return s;
  };
  const from = date(q.get("from")),
    to = date(q.get("to"));
  requireValue(!from || !to || from <= to, "Invalid date range.");
  const id = (k: string) => (q.get(k) ? integer(q.get(k)) : null);
  return {
    course: id("course"),
    semester: id("semester"),
    status: q.get("status") ?? "",
    from,
    to,
    page: integer(q.get("page") || 1, 1, 100000),
    period: ["day", "week", "month", "semester"].includes(
      String(q.get("period")),
    )
      ? String(q.get("period"))
      : "day",
  };
}
export function salesScope(db: Sql, owner: number | null, f: Filters) {
  return db`o.verified is not null and (${owner}::int is null or o.ambassador_id=${owner}) and o.ambassador_id is not null
    and (${f.course}::int is null or o.course_id=${f.course}) and (${f.semester}::int is null or o.semester_id=${f.semester})
    and (${f.status}='' or o.status=${f.status}) and (${f.from}::date is null or o.verified>=${f.from}::date)
    and (${f.to}::date is null or o.verified<${f.to}::date+interval '1 day')`;
}
export function saleRows(
  db: Sql,
  owner: number | null,
  f: Filters,
  limit: number | null = 25,
  pageSize = limit ?? 25,
) {
  return db`select o.id,o.promo_code,c.title,s.name semester,o.status,o.due,o.refunded,o.rate,o.commission,o.verified,
    o.commission-round(o.commission::numeric*o.refunded/o.due)::int earned from campus_orders o
    join courses c on c.id=o.course_id join campus_semesters s on s.id=o.semester_id where ${salesScope(db, owner, f)}
    order by o.verified desc,o.id desc limit ${limit} offset ${limit === null ? 0 : (f.page - 1) * pageSize}`;
}
export function csvCell(value: unknown) {
  const str = value instanceof Date ? value.toISOString() : String(value ?? "");
  return (
    '"' +
    (/^[\s]*[=+@\-\t\r]/.test(str) ? "'" : "") +
    str.replaceAll('"', '""') +
    '"'
  );
}
