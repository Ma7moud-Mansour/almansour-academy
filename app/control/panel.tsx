"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import AccessibleModal from "./accessible-modal";
import ConfirmDialog from "../confirm-dialog";

type Resource = "faqs" | "testimonials";
type Item = Record<string, string | number | boolean> & { id: number };
type Content = Record<Resource, Item[]>;

const definitions: Record<Resource, { title: string; fields: { key: string; label: string; long?: boolean }[] }> = {
  testimonials: { title: "آراء الطلاب", fields: [
    { key: "studentName", label: "اسم الطالب" }, { key: "studentLevel", label: "المرحلة" },
    { key: "quote", label: "رأي الطالب", long: true },
  ] },
  faqs: { title: "الأسئلة الشائعة", fields: [
    { key: "question", label: "السؤال" }, { key: "answer", label: "الإجابة", long: true },
  ] },
};

const empty: Content = { faqs: [], testimonials: [] };
const editableResources: Resource[] = ["testimonials", "faqs"];

export default function AdminPanel() {
  const [content, setContent] = useState<Content>(empty);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [editing, setEditing] = useState<{ resource: Resource; item?: Item } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ resource: Resource; id: number } | null>(null);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await fetch("/api/admin/content", { cache: "no-store" });
      const data = (await response.json()) as Content & { error?: string };
      if (!response.ok) throw new Error(data.error || "تعذر تحميل المحتوى");
      setContent(data);
      setLoaded(true);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "تعذّر تحميل المحتوى. راجع الاتصال وأعد المحاولة.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Loading remote state is the synchronization this effect owns.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function confirmRemove() {
    if (!pendingDelete) return;
    const { resource, id } = pendingDelete;
    setPendingDelete(null);
    const response = await fetch("/api/admin/content", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ resource, id }) });
    if (response.ok) await load(); else setMessage("تعذر حذف العنصر");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const payload = { ...values, resource: editing.resource, id: editing.item?.id, published: values.published === "on" };
    const response = await fetch("/api/admin/content", { method: editing.item ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const data = await response.json() as { error?: string };
    if (!response.ok) return setMessage(data.error || "تعذر حفظ التغييرات");
    setEditing(null); setMessage("تم حفظ التغييرات بنجاح"); await load();
  }

  const ready = loaded && !loading && !loadError;

  return <div aria-busy={loading}>
    {loading && <p role="status">{loaded ? "جارٍ تحديث المحتوى…" : "جارٍ تحميل المحتوى…"}</p>}
    {loadError && <p role="alert">{loadError} {loaded && "تظهر آخر نتيجة متاحة."} <button type="button" onClick={() => void load()}>إعادة المحاولة</button></p>}
    {message && <div className="admin-message">{message}</div>}
    {editableResources.map((resource) => <section className="admin-section" id={resource} key={resource}>
      <div className="admin-section-head"><div>{ready && <small>{content[resource].length} عنصر</small>}<h2>{definitions[resource].title}</h2></div><button type="button" onClick={() => setEditing({ resource })}>+ إضافة جديد</button></div>
      <div className="admin-list">{content[resource].map((item) => <article key={item.id}>
        <div className={item.published ? "status live" : "status"}>{item.published ? "منشور" : "مسودة"}</div>
        <div className="admin-item-copy"><b>{String(item.title || item.question || item.studentName)}</b><p>{String(item.description || item.answer || item.quote || "")}</p></div>
        <div className="admin-actions"><button type="button" onClick={() => setEditing({ resource, item })}>تعديل</button><button type="button" className="danger" onClick={() => setPendingDelete({ resource, id: item.id })}>حذف</button></div>
      </article>)}{ready && !content[resource].length && <p className="empty-admin-row">لا توجد عناصر مسجلة في هذا القسم حتى الآن.</p>}</div>
    </section>)}

    {editing && <AccessibleModal onClose={() => setEditing(null)} labelledBy="public-content-editor-title"><form onSubmit={save}>
      <div className="modal-head"><h2 id="public-content-editor-title">{editing.item ? "تعديل" : "إضافة"} {definitions[editing.resource].title}</h2><button type="button" onClick={() => setEditing(null)} aria-label="إغلاق نافذة المحتوى">×</button></div>
      {definitions[editing.resource].fields.map((field) => <label key={field.key}>{field.label}{field.long
        ? <textarea name={field.key} defaultValue={String(editing.item?.[field.key] ?? "")} required />
        : <input name={field.key} defaultValue={String(editing.item?.[field.key] ?? "")} required={!["tag", "icon", "studentLevel"].includes(field.key)} />}</label>)}
      <div className="form-row"><label>الترتيب<input type="number" name="sortOrder" defaultValue={String(editing.item?.sortOrder ?? content[editing.resource].length)} /></label><label className="publish-check"><input type="checkbox" name="published" defaultChecked={editing.item ? Boolean(editing.item.published) : true} /> منشور على الموقع</label></div>
      <button className="save-button" type="submit">حفظ التغييرات</button>
    </form></AccessibleModal>}
    <ConfirmDialog
      open={Boolean(pendingDelete)}
      danger
      title="حذف المحتوى"
      message="هل أنت متأكد من حذف هذا العنصر من الموقع؟"
      confirmLabel="حذف نهائي"
      onConfirm={confirmRemove}
      onCancel={() => setPendingDelete(null)}
    />
  </div>;
}
