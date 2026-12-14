"use client";
import { useAdminItems } from "./use-admin-items";
import { useState } from "react";
type Item = {
  id: number;
  courseTitle: string;
  studentName: string;
  studentEmail: string;
  rating: number;
  comment: string | null;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
};
export default function ReviewsPanel() {
  const { items, ready, loading, error, load } =
    useAdminItems<Item>("/api/admin/reviews");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  async function setStatus(id: number, status: Item["status"]) {
    if (saving || loading) return;
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/reviews", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, status }),
        }),
        data = (await response.json()) as { error?: string };
      if (!response.ok) return setMessage(data.error || "تعذر تحديث التقييم");
      setMessage("تم تحديث حالة التقييم");
      await load();
    } catch {
      setMessage(
        "تعذّر التحقق من نتيجة التحديث. راجع القائمة قبل تكرار القرار.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="admin-section" id="course-reviews">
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
          {ready && (
            <small>
              {items.filter((item) => item.status === "pending").length} في
              الانتظار
            </small>
          )}
          <h2>تقييمات الكورسات</h2>
        </div>
      </div>
      {saving && <p role="status">جارٍ حفظ القرار…</p>}
      {message && <div className="admin-message">{message}</div>}
      <div className="review-admin-list">
        {items.map((item) => (
          <article key={item.id}>
            <header>
              <div>
                <b>{item.studentName}</b>
                <small>
                  {item.courseTitle} · {item.studentEmail}
                </small>
              </div>
              <span>
                {"★".repeat(item.rating)}
                {"☆".repeat(5 - item.rating)}
              </span>
            </header>
            <p>{item.comment || "تقييم بدون تعليق"}</p>
            <footer>
              <em className={`review-state ${item.status}`}>
                {item.status === "approved"
                  ? "معتمد"
                  : item.status === "rejected"
                    ? "مرفوض"
                    : "بانتظار المراجعة"}
              </em>
              <button
                disabled={!ready || saving}
                onClick={() => setStatus(item.id, "approved")}
              >
                اعتماد
              </button>
              <button
                disabled={!ready || saving}
                onClick={() => setStatus(item.id, "rejected")}
              >
                رفض
              </button>
              <button
                disabled={!ready || saving}
                onClick={() => setStatus(item.id, "pending")}
              >
                إرجاع للمراجعة
              </button>
            </footer>
          </article>
        ))}
        {ready && !items.length && (
          <p className="empty-admin-row">لا توجد تقييمات من الطلاب حتى الآن.</p>
        )}
      </div>
    </section>
  );
}
