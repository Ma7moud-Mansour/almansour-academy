"use client";
import { FormEvent, useState } from "react";
import AccessibleModal from "./accessible-modal";
import ConfirmDialog from "../confirm-dialog";
import { useAdminItems } from "./use-admin-items";
type Item = {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  role: "super_admin" | "admin" | "instructor" | "content_editor";
  active: boolean;
  lastLoginAt: string | null;
};
export default function AdminsPanel() {
  const { items, ready, loading, error, load } =
    useAdminItems<Item>("/api/admin/admins");
  const [editing, setEditing] = useState<Item | Partial<Item> | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || saving) return;
    setSaving(true);
    setMessage("");
    try {
      const raw = Object.fromEntries(new FormData(event.currentTarget));
      const payload = { ...raw, id: editing.id, active: raw.active === "on" };
      const response = await fetch("/api/admin/admins", {
        method: editing.id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setMessage(data.error || "تعذر الحفظ");
        return;
      }
      setEditing(null);
      setMessage("تم حفظ الحساب بنجاح");
      await load();
    } catch {
      setMessage("تعذر حفظ الحساب. راجع الاتصال وأعد المحاولة.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmRemove() {
    if (pendingDeleteId === null || saving) return;
    const id = pendingDeleteId;
    setPendingDeleteId(null);
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/admins", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!response.ok) {
        setMessage("لا يمكن حذف هذا الحساب");
        return;
      }
      await load();
    } catch {
      setMessage("تعذر حذف الحساب. راجع الاتصال وأعد المحاولة.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="admin-section" id="admins" aria-busy={loading}>
      {loading && (
        <p role="status">
          {items.length ? "جارٍ تحديث القائمة…" : "جارٍ التحميل…"}
        </p>
      )}
      {error && (
        <p role="alert">
          {error} {items.length > 0 && "تظهر آخر نتيجة متاحة."}{" "}
          <button type="button" onClick={load}>
            إعادة المحاولة
          </button>
        </p>
      )}
      {message && <div className="admin-message">{message}</div>}
      <div className="admin-section-head">
        <div>
          {ready && <small>{items.length} حساب</small>}
          <h2>حسابات الإدارة</h2>
        </div>
        <button
          type="button"
          onClick={() => setEditing({ active: true, role: "content_editor" })}
        >
          + حساب جديد
        </button>
      </div>
      <div className="admin-list">
        {items.map((item) => (
          <article key={item.id}>
            <span className={item.active ? "status live" : "status"}>
              {item.active ? "نشط" : "موقوف"}
            </span>
            <div className="admin-item-copy">
              <b>{item.fullName}</b>
              <p>
                {item.email} · {roleName(item.role)}
              </p>
            </div>
            <div className="admin-actions">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditing(item)}
              >
                تعديل
              </button>
              <button
                type="button"
                disabled={saving}
                className="danger"
                onClick={() => setPendingDeleteId(item.id)}
              >
                حذف
              </button>
            </div>
          </article>
        ))}
        {ready && !items.length && (
          <p className="empty-admin-row">لا توجد حسابات إدارة مسجلة.</p>
        )}
      </div>
      {editing && (
        <AccessibleModal
          onClose={() => setEditing(null)}
          labelledBy="admin-editor-title"
        >
          <form onSubmit={save}>
            <div className="modal-head">
              <h2 id="admin-editor-title">
                {editing.id ? "تعديل الحساب" : "حساب إدارة جديد"}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="إغلاق نافذة حساب الإدارة"
              >
                ×
              </button>
            </div>
            <label>
              الاسم
              <input
                name="fullName"
                defaultValue={editing.fullName ?? ""}
                required
              />
            </label>
            <label>
              البريد
              <input
                name="email"
                type="email"
                defaultValue={editing.email ?? ""}
                required={!editing.id}
                disabled={Boolean(editing.id)}
              />
            </label>
            <label>
              الهاتف
              <input name="phone" defaultValue={editing.phone ?? ""} />
            </label>
            <label>
              الدور
              <select name="role" defaultValue={editing.role ?? "content_editor"}>
                <option value="content_editor">محرر محتوى</option>
                <option value="instructor">مدرس</option>
                <option value="admin">مدير</option>
                <option value="super_admin">مدير أعلى</option>
              </select>
            </label>
            <label className="wide-field">
              {editing.id
                ? "كلمة مرور جديدة (اتركها فارغة بدون تغيير)"
                : "كلمة المرور"}
              <input
                name="password"
                type="password"
                minLength={12}
                required={!editing.id}
              />
            </label>
            <label className="publish-check">
              <input
                name="active"
                type="checkbox"
                defaultChecked={editing.active ?? true}
              />{" "}
              الحساب نشط
            </label>
            <button disabled={saving} className="save-button">
              {saving ? "جارٍ الحفظ…" : "حفظ الحساب"}
            </button>
          </form>
        </AccessibleModal>
      )}
      <ConfirmDialog
        open={pendingDeleteId !== null}
        danger
        title="حذف حساب الإدارة"
        message="هل أنت متأكد من حذف حساب الإدارة نهائيًا؟"
        confirmLabel="حذف الحساب"
        onConfirm={confirmRemove}
        onCancel={() => setPendingDeleteId(null)}
      />
    </section>
  );
}
function roleName(role: Item["role"]) {
  return {
    super_admin: "مدير أعلى",
    admin: "مدير",
    instructor: "مدرس",
    content_editor: "محرر محتوى",
  }[role];
}
