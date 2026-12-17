"use client";

import { FormEvent, useCallback, useEffect, useState, useRef } from "react";
import { calculatePrice, formatEgp } from "../pricing";
import AccessibleModal from "./accessible-modal";
import ConfirmDialog from "../confirm-dialog";

type Category = {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
};
type Course = {
  id: number;
  categoryId: number | null;
  instructorId: number | null;
  tag: string;
  title: string;
  slug: string;
  description: string;
  longDescription: string | null;
  requirements: string | null;
  outcomes: string[];
  thumbnailUrl: string | null;
  trailerUrl: string | null;
  level: string;
  language: string;
  pricePiasters: number;
  discountType: "percentage" | "fixed" | null;
  discountValue: number;
  discountStartsAt: string | null;
  discountEndsAt: string | null;
  featured: boolean;
  status: "draft" | "published" | "archived";
  published: boolean;
  sortOrder: number;
};
type Module = {
  id: number;
  courseId: number;
  title: string;
  description: string | null;
  sortOrder: number;
  published: boolean;
};
type Lesson = {
  id: number;
  moduleId: number;
  title: string;
  slug: string;
  description: string;
  type: "video" | "article" | "live" | "file";
  content: string | null;
  videoUrl: string | null;
  attachmentUrl: string | null;
  durationMinutes: number;
  sortOrder: number;
  preview: boolean;
  published: boolean;
};
type Instructor = { id: number; fullName: string; role: string };
type Editing =
  | { resource: "category"; item?: Category }
  | { resource: "course"; item?: Course }
  | { resource: "module"; courseId: number; item?: Module }
  | { resource: "lesson"; moduleId: number; item?: Lesson };

export default function CoursesPanel({ role }: { role: string }) {
  const canEdit = role === "super_admin";
  const [page, setPage] = useState(1),
    [more, setMore] = useState(false);
  const instructorLocked = role === "instructor";
  const [categories, setCategories] = useState<Category[]>([]),
    [courses, setCourses] = useState<Course[]>([]),
    [modules, setModules] = useState<Module[]>([]),
    [lessons, setLessons] = useState<Lesson[]>([]),
    [instructors, setInstructors] = useState<Instructor[]>([]);
  const [loaded, setLoaded] = useState(false),
    [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState("");
  const [editing, setEditing] = useState<Editing | null>(null),
    [pendingDelete, setPendingDelete] = useState<{
      resource: "category" | "course" | "module" | "lesson";
      id: number;
    } | null>(null),
    [message, setMessage] = useState("");
  const active = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    setLoadError("");
    try {
      const response = await fetch(
        "/api/admin/courses?editor=legacy&page=" + page,
        {
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(15000),
          ]),
        },
      );
      const data = (await response.json()) as {
        hasMore: boolean;
        categories?: Category[];
        courses?: Course[];
        modules?: Module[];
        lessons?: Lesson[];
        instructors?: Instructor[];
        error?: string;
      };
      if (!response.ok) throw new Error(data.error || "تعذر تحميل الكورسات");
      if (controller.signal.aborted) return;
      setMore(data.hasMore);
      setCategories(data.categories ?? []);
      setCourses(data.courses ?? []);
      setModules(data.modules ?? []);
      setLessons(data.lessons ?? []);
      setInstructors(data.instructors ?? []);
      setLoaded(true);
    } catch (error) {
      if (!controller.signal.aborted) {
        setLoadError(
          error instanceof Error && error.name === "TimeoutError"
            ? "انتهت مهلة تحميل الكورسات. حاول مرة أخرى."
            : error instanceof Error
              ? error.message
              : "تعذر تحميل الكورسات. راجع الاتصال وأعد المحاولة.",
        );
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [page]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    return () => {
      active.current?.abort();
    };
  }, [load]);
  const ready = loaded && !loading && !loadError;

  const [unsaved, setUnsaved] = useState(false),
    [saving, setSaving] = useState(false),
    [saveError, setSaveError] = useState(""),
    [publication, setPublication] = useState("");
  function cancel() {
    if (
      saving ||
      (unsaved &&
        !window.confirm("إغلاق المحرر وتجاهل التعديلات غير المحفوظة؟"))
    )
      return;
    setUnsaved(false);
    setPublication("");
    setSaveError("");
    setEditing(null);
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      const raw = Object.fromEntries(new FormData(event.currentTarget));
      const payload = {
        ...raw,
        resource: editing.resource,
        id: editing.item?.id,
        courseId: editing.resource === "module" ? editing.courseId : undefined,
        moduleId: editing.resource === "lesson" ? editing.moduleId : undefined,
        published: raw.published === "on",
        preview: raw.preview === "on",
        featured: raw.featured === "on",
      };
      const response = await fetch("/api/admin/courses", {
        method: editing.item ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setSaveError(data.error || "تعذر الحفظ");
        return;
      }
      setUnsaved(false);
      setPublication("");
      setEditing(null);
      setMessage("تم حفظ المحتوى بنجاح");
      await load().catch(() =>
        setMessage("تم الحفظ وتعذر تحديث القائمة. أعد تحميل الصفحة."),
      );
    } catch {
      setSaveError("تعذر التحقق من الحفظ. راجع الاتصال والقائمة.");
    } finally {
      setSaving(false);
    }
  }
  function remove(
    resource: "category" | "course" | "module" | "lesson",
    id: number,
  ) {
    setPendingDelete({ resource, id });
  }
  async function confirmRemove() {
    if (!pendingDelete) return;
    const { resource, id } = pendingDelete;
    setPendingDelete(null);
    const response = await fetch("/api/admin/courses", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resource, id }),
    });
    if (!response.ok) {
      const data = (await response.json()) as { error?: string };
      setMessage(data.error || "تعذر الحذف");
      return;
    }
    await load();
  }

  return (
    <section
      className="admin-section months-admin"
      id="courses-admin"
      aria-busy={loading}
    >
      {loading && (
        <p role="status">
          {courses.length ? "جارٍ تحديث الكورسات…" : "جارٍ تحميل الكورسات…"}
        </p>
      )}
      {loadError && (
        <p role="alert">
          {loadError} {courses.length > 0 && "تظهر آخر نتيجة متاحة."}{" "}
          <button type="button" onClick={() => void load()}>
            إعادة المحاولة
          </button>
        </p>
      )}
      {message && <div className="admin-message">{message}</div>}
      <div className="admin-section-head">
        <div>
          {ready && (
            <small>
              {courses.length} كورس · {categories.length} تصنيف
            </small>
          )}
          <h2>الكورسات والمحتوى</h2>
        </div>
        {!instructorLocked && (
          <div className="admin-head-actions">
            <button onClick={() => setEditing({ resource: "category" })}>
              + تصنيف
            </button>
            <button onClick={() => setEditing({ resource: "course" })}>
              + كورس جديد
            </button>
          </div>
        )}
      </div>
      {categories.length > 0 && (
        <div className="course-category-chips">
          {categories.map((category) => (
            <span key={category.id}>
              {category.name}
              {!instructorLocked && (
                <>
                  <button
                    onClick={() =>
                      setEditing({ resource: "category", item: category })
                    }
                  >
                    تعديل
                  </button>
                  <button onClick={() => remove("category", category.id)}>
                    ×
                  </button>
                </>
              )}
            </span>
          ))}
        </div>
      )}
      {!canEdit && (
        <p>
          تعديل المحتوى والنشر من صلاحيات المالك. اطلب منه مراجعة التغييرات على
          الكورسات القديمة.
        </p>
      )}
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
      <div className="month-admin-list">
        {courses.map((course) => {
          const courseModules = modules.filter(
              (module) => module.courseId === course.id,
            ),
            price = calculatePrice(course);
          return (
            <article className="month-admin-card" key={course.id}>
              <header>
                <Status published={course.published} />
                <div className="admin-item-copy">
                  <b>{course.title}</b>
                  <p>
                    {categories.find(
                      (category) => category.id === course.categoryId,
                    )?.name || "بدون تصنيف"}{" "}
                    · {course.level} · {formatEgp(price.finalPrice)} · /courses/
                    {course.slug}
                  </p>
                </div>
                {canEdit && (
                  <Actions
                    edit={() =>
                      setEditing({ resource: "course", item: course })
                    }
                    remove={
                      instructorLocked
                        ? undefined
                        : () => remove("course", course.id)
                    }
                  />
                )}
              </header>
              <div className="lecture-admin-list">
                {courseModules.map((module) => (
                  <section className="course-module-admin" key={module.id}>
                    <div className="course-module-admin-head">
                      <Status published={module.published} />
                      <div className="admin-item-copy">
                        <b>{module.title}</b>
                        <p>
                          {
                            lessons.filter(
                              (lesson) => lesson.moduleId === module.id,
                            ).length
                          }{" "}
                          محاضرة
                        </p>
                      </div>
                      {canEdit && (
                        <Actions
                          edit={() =>
                            setEditing({
                              resource: "module",
                              courseId: course.id,
                              item: module,
                            })
                          }
                          remove={() => remove("module", module.id)}
                        />
                      )}
                    </div>
                    {lessons
                      .filter((lesson) => lesson.moduleId === module.id)
                      .map((lesson) => (
                        <div className="lecture-admin-row" key={lesson.id}>
                          <Status published={lesson.published} />
                          <div className="admin-item-copy">
                            <b>{lesson.title}</b>
                            <p>
                              {lesson.type} · {lesson.durationMinutes} دقيقة{" "}
                              {lesson.preview ? "· معاينة مجانية" : ""}
                            </p>
                          </div>
                          {canEdit && (
                            <Actions
                              edit={() =>
                                setEditing({
                                  resource: "lesson",
                                  moduleId: module.id,
                                  item: lesson,
                                })
                              }
                              remove={() => remove("lesson", lesson.id)}
                            />
                          )}
                        </div>
                      ))}
                    {canEdit && (
                      <button
                        className="add-lecture-button"
                        onClick={() =>
                          setEditing({
                            resource: "lesson",
                            moduleId: module.id,
                          })
                        }
                      >
                        + إضافة محاضرة
                      </button>
                    )}
                  </section>
                ))}
                {!courseModules.length && (
                  <p className="empty-admin-row">لا توجد وحدات داخل الكورس.</p>
                )}
                {canEdit && (
                  <button
                    className="add-lecture-button"
                    onClick={() =>
                      setEditing({ resource: "module", courseId: course.id })
                    }
                  >
                    + إضافة وحدة
                  </button>
                )}
              </div>
            </article>
          );
        })}
        {ready && !courses.length && (
          <p className="empty-admin-row">ابدأ بإنشاء أول كورس.</p>
        )}
      </div>
      {editing && (
        <AccessibleModal onClose={cancel} labelledBy="course-editor-title">
          <form
            className="content-builder-form"
            onChange={(e) => {
              setUnsaved(true);
              const f = new FormData(e.currentTarget);
              setPublication(
                f.get("published") === "on" && f.get("status") === "published"
                  ? "منشور للطلاب"
                  : "غير منشور",
              );
            }}
            onSubmit={save}
          >
            <div className="modal-head">
              <h2 id="course-editor-title">
                {editing.item ? "تعديل" : "إضافة"} {label(editing.resource)}
              </h2>
              <button
                type="button"
                onClick={cancel}
                aria-label="إغلاق نافذة المحتوى"
              >
                ×
              </button>
            </div>
            {editing.resource === "category" ? (
              <CategoryFields item={editing.item} />
            ) : editing.resource === "course" ? (
              <CourseFields
                item={editing.item}
                categories={categories}
                instructors={instructors}
                instructorLocked={!canEdit}
              />
            ) : editing.resource === "module" ? (
              <ModuleFields item={editing.item} />
            ) : (
              <LessonFields item={editing.item} />
            )}
            <footer className="editor-save">
              {saveError && <span role="alert">{saveError}</span>}
              {editing.resource === "course" && (
                <span role="status">
                  {publication ||
                    (editing.item?.published &&
                    editing.item.status === "published"
                      ? "منشور للطلاب"
                      : "غير منشور")}
                </span>
              )}
              <button type="button" onClick={cancel}>
                إلغاء
              </button>
              <button disabled={saving} className="save-button" type="submit">
                {saving ? "جارٍ الحفظ…" : "حفظ التغييرات"}
              </button>
            </footer>
          </form>
        </AccessibleModal>
      )}
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        danger
        title="تأكيد الحذف"
        message={
          pendingDelete?.resource === "course"
            ? "حذف الكورس سيحذف وحداته ومحاضراته واختباراته نهائيًا. هل أنت متأكد؟"
            : "هل أنت متأكد من حذف هذا العنصر نهائيًا؟"
        }
        confirmLabel="حذف نهائي"
        onConfirm={confirmRemove}
        onCancel={() => setPendingDelete(null)}
      />
    </section>
  );
}

function CategoryFields({ item }: { item?: Category }) {
  return (
    <>
      <label>
        اسم التصنيف
        <input name="name" defaultValue={item?.name ?? ""} required />
      </label>
      <label>
        الرابط المختصر
        <input name="slug" dir="ltr" defaultValue={item?.slug ?? ""} />
      </label>
      <label className="wide-field">
        الوصف
        <textarea name="description" defaultValue={item?.description ?? ""} />
      </label>
      <label>
        الترتيب
        <input
          name="sortOrder"
          type="number"
          min="0"
          defaultValue={item?.sortOrder ?? 0}
        />
      </label>
    </>
  );
}
function CourseFields({
  item,
  categories,
  instructors,
  instructorLocked,
}: {
  item?: Course;
  categories: Category[];
  instructors: Instructor[];
  instructorLocked: boolean;
}) {
  return (
    <>
      <h3>الأساسيات</h3>
      <label>
        اسم الكورس
        <input name="title" defaultValue={item?.title ?? ""} required />
      </label>
      <label>
        الرابط المختصر
        <input name="slug" dir="ltr" defaultValue={item?.slug ?? ""} />
      </label>
      <label>
        التصنيف
        <select name="categoryId" defaultValue={item?.categoryId ?? ""}>
          <option value="">بدون تصنيف</option>
          {categories.map((category) => (
            <option value={category.id} key={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </label>
      {!instructorLocked && (
        <label>
          المحاضر
          <select name="instructorId" defaultValue={item?.instructorId ?? ""}>
            <option value="">غير محدد</option>
            {instructors.map((instructor) => (
              <option value={instructor.id} key={instructor.id}>
                {instructor.fullName}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        المستوى
        <select name="level" defaultValue={item?.level ?? "مبتدئ"}>
          <option>مبتدئ</option>
          <option>متوسط</option>
          <option>متقدم</option>
          <option>كل المستويات</option>
        </select>
      </label>
      <label>
        اللغة
        <input name="language" defaultValue={item?.language ?? "العربية"} />
      </label>
      <h3>التسعير</h3>
      <label>
        السعر بالجنيه
        <input
          name="price"
          list="semester-price"
          type="number"
          min="0"
          step=".01"
          defaultValue={(item?.pricePiasters ?? 0) / 100}
        />
      </label>
      <label>
        وسم مختصر
        <input
          name="tag"
          defaultValue={item?.tag ?? ""}
          placeholder="الأكثر طلبًا"
        />
      </label>
      <h3>المحتوى</h3>
      <label className="wide-field">
        الوصف المختصر
        <textarea
          name="description"
          defaultValue={item?.description ?? ""}
          required
        />
      </label>
      <label className="wide-field">
        الوصف الكامل
        <textarea
          name="longDescription"
          defaultValue={item?.longDescription ?? ""}
        />
      </label>
      <label className="wide-field">
        ما الذي سيتعلمه الطالب؟ (عنصر في كل سطر)
        <textarea
          name="outcomes"
          defaultValue={item?.outcomes?.join("\n") ?? ""}
        />
      </label>
      <label className="wide-field">
        المتطلبات
        <textarea name="requirements" defaultValue={item?.requirements ?? ""} />
      </label>
      <label className="wide-field">
        رابط الصورة
        <input
          name="thumbnailUrl"
          type="url"
          dir="ltr"
          defaultValue={item?.thumbnailUrl ?? ""}
        />
      </label>
      <label className="wide-field">
        رابط الفيديو التعريفي
        <input
          name="trailerUrl"
          type="url"
          dir="ltr"
          defaultValue={item?.trailerUrl ?? ""}
        />
      </label>
      <DiscountFields item={item} />
      <label>
        الترتيب
        <input
          name="sortOrder"
          type="number"
          min="0"
          defaultValue={item?.sortOrder ?? 0}
        />
      </label>
      {!instructorLocked && <h3>النشر</h3>}
      {!instructorLocked && (
        <label>
          الحالة
          <select name="status" defaultValue={item?.status ?? "draft"}>
            <option value="draft">مسودة</option>
            <option value="published">منشور</option>
            <option value="archived">مؤرشف</option>
          </select>
        </label>
      )}
      {!instructorLocked && (
        <div className="form-row wide-field">
          <label className="publish-check">
            <input
              name="featured"
              type="checkbox"
              defaultChecked={item?.featured ?? false}
            />{" "}
            مميز في الرئيسية
          </label>
          <label className="publish-check">
            <input
              name="published"
              type="checkbox"
              defaultChecked={item?.published ?? false}
            />{" "}
            منشور للطلاب
          </label>
        </div>
      )}
    </>
  );
}
function ModuleFields({ item }: { item?: Module }) {
  return (
    <>
      <label>
        اسم الوحدة
        <input name="title" defaultValue={item?.title ?? ""} required />
      </label>
      <label>
        الترتيب
        <input
          name="sortOrder"
          type="number"
          min="0"
          defaultValue={item?.sortOrder ?? 0}
        />
      </label>
      <label className="wide-field">
        الوصف
        <textarea name="description" defaultValue={item?.description ?? ""} />
      </label>
      <label className="publish-check">
        <input
          name="published"
          type="checkbox"
          defaultChecked={item?.published ?? false}
        />{" "}
        منشورة
      </label>
    </>
  );
}
function LessonFields({ item }: { item?: Lesson }) {
  return (
    <>
      <label>
        اسم المحاضرة
        <input name="title" defaultValue={item?.title ?? ""} required />
      </label>
      <label>
        الرابط المختصر
        <input name="slug" dir="ltr" defaultValue={item?.slug ?? ""} />
      </label>
      <label>
        النوع
        <select name="type" defaultValue={item?.type ?? "video"}>
          <option value="video">فيديو</option>
          <option value="article">مقال</option>
          <option value="live">بث مباشر</option>
          <option value="file">ملف</option>
        </select>
      </label>
      <label>
        المدة بالدقائق
        <input
          name="durationMinutes"
          type="number"
          min="0"
          defaultValue={item?.durationMinutes ?? 0}
        />
      </label>
      <label className="wide-field">
        الوصف
        <textarea
          name="description"
          defaultValue={item?.description ?? ""}
          required
        />
      </label>
      <label className="wide-field">
        المحتوى النصي
        <textarea name="content" defaultValue={item?.content ?? ""} />
      </label>
      <label className="wide-field">
        رابط الفيديو أو البث
        <input
          name="videoUrl"
          type="url"
          dir="ltr"
          defaultValue={item?.videoUrl ?? ""}
        />
      </label>
      <label className="wide-field">
        رابط المرفقات
        <input
          name="attachmentUrl"
          type="url"
          dir="ltr"
          defaultValue={item?.attachmentUrl ?? ""}
        />
      </label>
      <label>
        الترتيب
        <input
          name="sortOrder"
          type="number"
          min="0"
          defaultValue={item?.sortOrder ?? 0}
        />
      </label>
      <div className="form-row wide-field">
        <label className="publish-check">
          <input
            name="preview"
            type="checkbox"
            defaultChecked={item?.preview ?? false}
          />{" "}
          معاينة مجانية
        </label>
        <label className="publish-check">
          <input
            name="published"
            type="checkbox"
            defaultChecked={item?.published ?? false}
          />{" "}
          منشورة
        </label>
      </div>
    </>
  );
}
function DiscountFields({ item }: { item?: Course }) {
  return (
    <>
      <label>
        نوع الخصم
        <select name="discountType" defaultValue={item?.discountType ?? ""}>
          <option value="">بدون خصم</option>
          <option value="percentage">نسبة مئوية</option>
          <option value="fixed">مبلغ ثابت</option>
        </select>
      </label>
      <label>
        قيمة الخصم
        <input
          name="discountValue"
          type="number"
          min="0"
          step=".01"
          defaultValue={
            item?.discountType === "fixed"
              ? item.discountValue / 100
              : (item?.discountValue ?? 0)
          }
        />
      </label>
      <label>
        بداية الخصم
        <input
          name="discountStartsAt"
          type="datetime-local"
          defaultValue={dateValue(item?.discountStartsAt)}
        />
      </label>
      <label>
        نهاية الخصم
        <input
          name="discountEndsAt"
          type="datetime-local"
          defaultValue={dateValue(item?.discountEndsAt)}
        />
      </label>
    </>
  );
}
function Status({ published }: { published: boolean }) {
  return (
    <div className={published ? "status live" : "status"}>
      {published ? "منشور" : "مسودة"}
    </div>
  );
}
function Actions({ edit, remove }: { edit: () => void; remove?: () => void }) {
  return (
    <div className="admin-actions">
      <button onClick={edit}>تعديل</button>
      {remove && (
        <button className="danger" onClick={remove}>
          حذف
        </button>
      )}
    </div>
  );
}
function label(resource: Editing["resource"]) {
  return resource === "category"
    ? "تصنيف"
    : resource === "course"
      ? "كورس"
      : resource === "module"
        ? "وحدة"
        : "محاضرة";
}
function dateValue(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
