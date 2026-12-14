"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import AccessibleModal from "./accessible-modal";
import ConfirmDialog from "../confirm-dialog";

type Item = {
  id: number;
  courseId: number | null;
  courseTitle: string | null;
  authorName: string | null;
  title: string;
  body: string;
  published: boolean;
  createdAt: string;
};
type Course = { id: number; title: string };

export default function AnnouncementsPanel({ role }: { role: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [itemsResponse, coursesResponse] = await Promise.all([
        fetch("/api/admin/announcements", { cache: "no-store" }),
        fetch("/api/admin/courses?titles=1", { cache: "no-store" }),
      ]);
      const itemsData = (await itemsResponse.json()) as {
        items?: Item[];
        error?: string;
      };
      const coursesData = (await coursesResponse.json()) as {
        courses?: Course[];
        error?: string;
      };
      if (!itemsResponse.ok)
        throw new Error(itemsData.error || "تعذر تحميل الإعلانات");
      if (!coursesResponse.ok)
        throw new Error(coursesData.error || "تعذر تحميل الكورسات");
      setItems(itemsData.items ?? []);
      setCourses(coursesData.courses ?? []);
      setLoaded(true);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "تعذّر تحميل الإعلانات. راجع الاتصال وأعد المحاولة.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const current = editing && editing !== "new" ? editing : null;
    const response = await fetch("/api/admin/announcements", {
      method: current ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...values,
        id: current?.id,
        published: values.published === "on",
      }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) return setMessage(data.error || "تعذر الحفظ");
    setEditing(null);
    setMessage("تم حفظ الإعلان");
    await load();
  }

  async function confirmRemove() {
    if (pendingDeleteId === null) return;
    const id = pendingDeleteId;
    setPendingDeleteId(null);
    const response = await fetch("/api/admin/announcements", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (!response.ok) return setMessage("تعذر حذف الإعلان");
    await load();
  }

  const current = editing && editing !== "new" ? editing : null;

  const ready = loaded && !loading && !loadError;

  return (
    <section className="admin-section" id="announcements" aria-busy={loading}>
      {loading && (
        <p role="status">
          {items.length ? "جارٍ تحديث الإعلانات…" : "جارٍ التحميل…"}
        </p>
      )}
      {loadError && (
        <p role="alert">
          {loadError} {items.length > 0 && "تظهر آخر نتيجة متاحة."}{" "}
          <button type="button" onClick={() => void load()}>
            إعادة المحاولة
          </button>
        </p>
      )}
      <div className="admin-section-head">
        <div>
          {ready && <small>{items.length} إعلان</small>}
          <h2>إعلانات المنصة والكورسات</h2>
        </div>
        <button type="button" onClick={() => setEditing("new")}>
          + إعلان جديد
        </button>
      </div>
      {message && <div className="admin-message">{message}</div>}
      <div className="admin-list">
        {items.map((item) => (
          <article key={item.id}>
            <div className={item.published ? "status live" : "status"}>
              {item.published ? "منشور" : "مسودة"}
            </div>
            <div className="admin-item-copy">
              <b>{item.title}</b>
              <p>
                {item.courseTitle || "كل المنصة"} · {item.body}
              </p>
            </div>
            <div className="admin-actions">
              <button onClick={() => setEditing(item)}>تعديل</button>
              <button
                className="danger"
                onClick={() => setPendingDeleteId(item.id)}
              >
                حذف
              </button>
            </div>
          </article>
        ))}
        {ready && !items.length && (
          <p className="empty-admin-row">
            استخدم «إعلان جديد» لإرسال أول تحديث للطلاب.
          </p>
        )}
      </div>

      {editing && (
        <AccessibleModal
          onClose={() => setEditing(null)}
          labelledBy="announcement-editor-title"
        >
          <form onSubmit={save}>
            <div className="modal-head">
              <h2 id="announcement-editor-title">
                {current ? "تعديل الإعلان" : "إعلان جديد"}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="إغلاق نافذة الإعلان"
              >
                ×
              </button>
            </div>
            <label>
              الكورس
              <select
                name="courseId"
                required={role === "instructor"}
                defaultValue={current?.courseId ?? ""}
              >
                {role !== "instructor" && (
                  <option value="">إعلان عام لكل المنصة</option>
                )}
                {role === "instructor" && <option value="">اختر الكورس</option>}
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              العنوان
              <input
                name="title"
                required
                maxLength={220}
                defaultValue={current?.title ?? ""}
              />
            </label>
            <label>
              المحتوى
              <textarea
                name="body"
                required
                maxLength={10000}
                defaultValue={current?.body ?? ""}
              />
            </label>
            <label className="publish-check">
              <input
                name="published"
                type="checkbox"
                defaultChecked={current?.published ?? false}
              />{" "}
              نشر الإعلان
            </label>
            <button className="save-button" type="submit">
              حفظ الإعلان
            </button>
          </form>
        </AccessibleModal>
      )}

      <ConfirmDialog
        open={pendingDeleteId !== null}
        danger
        title="حذف الإعلان"
        message="هل أنت متأكد من حذف هذا الإعلان نهائيًا؟"
        confirmLabel="حذف الإعلان"
        onConfirm={confirmRemove}
        onCancel={() => setPendingDeleteId(null)}
      />
    </section>
  );
}
