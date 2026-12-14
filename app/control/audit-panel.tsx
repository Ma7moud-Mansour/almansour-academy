"use client";
import { useAdminItems } from "./use-admin-items";
import { useState } from "react";
type Item = {
  id: number;
  adminName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
};
import { DetailValues } from "../detail-values";
import Link from "next/link";
export default function AuditPanel({
  teaching = false,
}: {
  teaching?: boolean;
}) {
  const { items, ready, loading, error, load } =
    useAdminItems<Item>("/api/admin/audit");
  const [search, setSearch] = useState(""),
    [day, setDay] = useState("");
  const visible = items.filter(
    (i) =>
      [
        label(i.action),
        i.action,
        entityLabel(i.entityType),
        i.entityId,
        i.adminName,
      ]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()) &&
      (!day ||
        new Date(i.createdAt).toLocaleDateString("sv-SE", {
          timeZone: "Africa/Cairo",
        }) === day),
  );
  return (
    <section className="admin-section" id="audit">
      {loading && (
        <p role="status">
          {items.length ? "جارٍ تحديث القائمة…" : "جارٍ التحميل…"}
        </p>
      )}
      {error && (
        <p role="alert">
          {error} {items.length > 0 && "تظهر آخر نتيجة متاحة."}{" "}
          <button onClick={load}>إعادة المحاولة</button>
        </p>
      )}
      <div className="admin-section-head">
        <div>
          {ready && <small>ضمن آخر {items.length} عملية · توقيت القاهرة</small>}
          <h2>سجل عمليات الإدارة</h2>
        </div>
      </div>
      {teaching && (
        <Link
          className="control-secondary-action"
          href="/control/teaching?tab=audit"
        >
          سجل التدريس والتسويات
        </Link>
      )}
      <div className="queue-tools">
        <label>
          بحث في السجل المعروض{" "}
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="الفعل أو الكيان أو المسؤول"
          />
        </label>
        <label>
          يوم العملية{" "}
          <input
            type="date"
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </label>
        <button
          onClick={() => {
            setSearch("");
            setDay("");
          }}
        >
          مسح
        </button>
      </div>
      <div className="audit-list">
        {visible.map((item) => (
          <article key={item.id}>
            <b>
              {label(item.action)} · {entityLabel(item.entityType)} #
              {item.entityId || "—"}
            </b>
            <span>
              {new Date(item.createdAt).toLocaleString("ar-EG", {
                timeZone: "Africa/Cairo",
              })}{" "}
              · {item.adminName || "حساب محذوف"}
            </span>
            {Object.keys(item.metadata ?? {}).length > 0 && (
              <details>
                <summary>تفاصيل العملية</summary>
                <DetailValues value={item.metadata} />
              </details>
            )}
          </article>
        ))}
        {ready && !visible.length && (
          <p className="empty-admin-row">
            {items.length
              ? "لا توجد نتائج مطابقة"
              : "لا توجد عمليات مسجلة بعد."}
          </p>
        )}
      </div>
    </section>
  );
}
function label(action: string) {
  return (
    (
      {
        create: "إضافة",
        update: "تعديل",
        delete: "حذف",
        grade: "تصحيح",
        grant_student_access: "منح صلاحية",
        revoke_student_access: "سحب صلاحية",
      } as Record<string, string>
    )[action] || action
  );
}
function entityLabel(entity: string) {
  return (
    (
      {
        student: "طالب",
        admin: "حساب إدارة",
        course: "كورس",
        category: "تصنيف",
        module: "وحدة",
        lesson: "محاضرة",
        assignment: "واجب",
        quiz: "اختبار",
        question: "سؤال",
        announcement: "إعلان",
        review: "تقييم",
      } as Record<string, string>
    )[entity] || entity
  );
}
