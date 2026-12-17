"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import StudentAccessModal from "./student-access-modal";
import AccessibleModal from "./accessible-modal";
import ConfirmDialog from "../confirm-dialog";

type Student = {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  studyYear: number;
  faculty: string;
  university: string;
  active: boolean;
  createdAt: string;
};

async function fetchPage(page: number, query: string, signal: AbortSignal) {
  const response = await fetch(
    `/api/admin/students?page=${page}&q=${encodeURIComponent(query)}`,
    { cache: "no-store", signal },
  );
  const data = (await response.json()) as {
    students: Student[];
    hasMore: boolean;
    error?: string;
  };
  if (!response.ok) throw new Error(data.error || "تعذر تحميل الطلاب");
  return data;
}
export default function StudentsPanel() {
  const [students, setStudents] = useState<Student[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [editing, setEditing] = useState<Student | null>(null);
  const [managingAccess, setManagingAccess] = useState<Student | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Student | null>(null);
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1),
    [more, setMore] = useState(false);
  const active = useRef<AbortController | null>(null);
  const seq = useRef(0);
  const invalidate = useCallback(() => {
    active.current?.abort();
    seq.current++;
  }, []);
  const load = useCallback(async () => {
    const id = ++seq.current;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    setLoadError("");
    try {
      const data = await fetchPage(
        page,
        query,
        AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
      );
      if (id === seq.current) {
        setStudents(data.students);
        setMore(data.hasMore);
        setLoaded(true);
      }
    } catch (error) {
      if (id === seq.current) {
        setLoadError(
          error instanceof Error && error.name === "TimeoutError"
            ? "انتهت مهلة تحميل الطلاب. حاول مرة أخرى."
            : error instanceof Error
              ? error.message
              : "تعذر تحميل الطلاب. راجع الاتصال وأعد المحاولة.",
        );
      }
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, [page, query]);
  useEffect(() => {
    const timer = setTimeout(() => void load(), 200);
    return () => {
      clearTimeout(timer);
      invalidate();
    };
  }, [load, invalidate]);
  const ready = loaded && !loading && !loadError;
  const visibleStudents = students;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const response = await fetch("/api/admin/students", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...values,
        id: editing.id,
        active: values.active === "on",
      }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) return setMessage(data.error || "تعذر حفظ بيانات الطالب");
    setEditing(null);
    setMessage("تم تحديث بيانات الطالب");
    await load();
  }

  async function confirmRemove() {
    if (!pendingDelete) return;
    const id = pendingDelete.id;
    setPendingDelete(null);
    const response = await fetch("/api/admin/students", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (response.ok) await load();
    else {
      const data = (await response.json()) as { error?: string };
      setMessage(data.error || "تعذر حذف الطالب");
    }
  }

  async function exportCsv() {
    const all: Student[] = [];
    try {
      for (let n = 1; ; n++) {
        const result = await fetchPage(n, query, AbortSignal.timeout(15000));
        all.push(...result.students);
        if (!result.hasMore) break;
      }
    } catch {
      setMessage("تعذر تصدير الطلاب");
      return;
    }
    const columns = [
      "الاسم",
      "البريد الإلكتروني",
      "الموبايل",
      "السنة الجامعية",
      "الكلية",
      "الجامعة",
      "الحالة",
    ];
    const rows = all.map((student) => [
      student.fullName,
      student.email,
      student.phone,
      student.studyYear,
      student.faculty,
      student.university,
      student.active ? "نشط" : "موقوف",
    ]);
    const csv = `\uFEFF${[columns, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `almansour-students-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="admin-section" id="students" aria-busy={loading}>
      {loading && (
        <p role="status">
          {students.length ? "جارٍ تحديث قائمة الطلاب…" : "جارٍ التحميل…"}
        </p>
      )}
      {loadError && (
        <p role="alert">
          {loadError} {students.length > 0 && "تظهر آخر نتيجة متاحة."}{" "}
          <button type="button" onClick={() => void load()}>
            إعادة المحاولة
          </button>
        </p>
      )}
      <div className="admin-section-head">
        <div>
          {ready && <small>{visibleStudents.length} طالب في الصفحة</small>}
          <h2>الطلاب المسجلون</h2>
        </div>
        <div className="admin-list-tools">
          <label>
            <span className="sr-only">بحث في الطلاب</span>
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setPage(1);
                setQuery(event.target.value);
              }}
              placeholder="ابحث بالاسم أو البريد أو الجامعة"
            />
          </label>
          <button
            type="button"
            onClick={exportCsv}
            disabled={!visibleStudents.length}
          >
            تصدير CSV
          </button>
        </div>
      </div>
      {message && <div className="admin-message">{message}</div>}
      {(page > 1 || more) && (
        <div className="admin-head-actions">
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>
            السابق
          </button>
          <span>صفحة {page}</span>
          <button disabled={!more} onClick={() => setPage(page + 1)}>
            التالي
          </button>
        </div>
      )}
      <div className="admin-list">
        {visibleStudents.map((student) => (
          <article key={student.id}>
            <div className={student.active ? "status live" : "status"}>
              {student.active ? "نشط" : "موقوف"}
            </div>
            <div className="admin-item-copy">
              <b>{student.fullName}</b>
              <p>
                {student.email} · {student.phone} · الفرقة {student.studyYear} ·{" "}
                {student.faculty} · {student.university}
              </p>
            </div>
            <div className="admin-actions">
              <button onClick={() => setManagingAccess(student)}>
                الصلاحيات
              </button>
              <button onClick={() => setEditing(student)}>تعديل</button>
              <button
                className="danger"
                onClick={() => setPendingDelete(student)}
              >
                حذف
              </button>
            </div>
          </article>
        ))}
        {ready && !visibleStudents.length && (
          <p className="empty-admin-row">
            {query
              ? "لا توجد نتائج مطابقة للبحث."
              : "لا توجد حسابات طلاب حتى الآن."}
          </p>
        )}
      </div>
      {editing && (
        <AccessibleModal
          onClose={() => setEditing(null)}
          labelledBy="edit-student-title"
        >
          <form onSubmit={save}>
            <div className="modal-head">
              <h2 id="edit-student-title">تعديل بيانات الطالب</h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="إغلاق نافذة التعديل"
              >
                ×
              </button>
            </div>
            <label>
              الاسم
              <input
                name="fullName"
                minLength={5}
                maxLength={160}
                defaultValue={editing.fullName}
                required
              />
            </label>
            <label>
              الموبايل
              <input
                name="phone"
                pattern="01[0125][0-9]{8}"
                inputMode="numeric"
                dir="ltr"
                defaultValue={editing.phone}
                required
              />
            </label>
            <label>
              السنة الجامعية
              <select name="studyYear" defaultValue={editing.studyYear}>
                {studyYears.map((year) => (
                  <option key={year} value={year}>
                    الفرقة {year}
                  </option>
                ))}
              </select>
            </label>
            <label>
              الكلية
              <input
                name="faculty"
                minLength={2}
                maxLength={180}
                defaultValue={editing.faculty}
                required
              />
            </label>
            <label>
              الجامعة
              <input
                name="university"
                minLength={2}
                maxLength={180}
                defaultValue={editing.university}
                required
              />
            </label>
            <label className="publish-check">
              <input
                type="checkbox"
                name="active"
                defaultChecked={editing.active}
              />{" "}
              الحساب نشط
            </label>
            <button className="save-button" type="submit">
              حفظ التغييرات
            </button>
          </form>
        </AccessibleModal>
      )}
      {managingAccess && (
        <StudentAccessModal
          student={managingAccess}
          onClose={() => setManagingAccess(null)}
        />
      )}
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        danger
        title="حذف حساب الطالب"
        message={
          pendingDelete
            ? `هل أنت متأكد من حذف حساب «${pendingDelete.fullName}» نهائيًا؟ لا يمكن التراجع عن هذا الإجراء.`
            : ""
        }
        confirmLabel="حذف الحساب"
        onConfirm={confirmRemove}
        onCancel={() => setPendingDelete(null)}
      />
    </section>
  );
}

const studyYears = [1, 2, 3, 4, 5, 6, 7];
function csvCell(value: string | number) {
  const text = String(value);
  const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}
