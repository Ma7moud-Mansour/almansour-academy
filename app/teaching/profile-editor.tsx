"use client";
import { useState } from "react";
import Link from "next/link";
import {
  completion,
  fields,
  keys,
  links,
  publicFields,
  required,
  sections,
  statuses,
  validLink,
  type Key,
  type Options,
  type PublicBio,
} from "./bio";
import type { Workspace } from "./public-profile";
import { ProfileView } from "../instructors/person";
import s from "../instructors/people.module.css";

const options = {
  visible: ["إظهار الملف للعامة", "Public visibility"],
  featured: ["مميز على الرئيسية", "Featured on homepage"],
  founder: ["المؤسس والمحاضر", "Founder & Instructor"],
  show_students: ["إظهار عدد الطلاب", "Show student count"],
  show_links: ["إظهار الروابط المعتمدة", "Show approved links"],
} as const;
function focusError(element: HTMLParagraphElement | null) {
  element?.focus();
}
type Flag = keyof typeof options;
export default function Editor({
  data: d,
  en,
  courseCount,
  children,
}: {
  data: Workspace;
  en: boolean;
  courseCount: number;
  children: React.ReactNode;
}) {
  const i = en ? 1 : 0,
    t = (ar: string, english: string) => (en ? english : ar);
  const [content, setContent] = useState(d.content);
  const [image, setImage] = useState<string | null>();
  const [settings, setSettings] = useState<Options>(d.options);
  const [feedback, setFeedback] = useState("");
  const [preview, setPreview] = useState<"draft" | "published" | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const pending = d.status === "pending",
    photo = image === undefined ? d.photo : image || "";
  const missing = required.filter((k) => !content[k].trim());
  const invalid = links.filter((k) => content[k] && !validLink(k, content[k]));
  const percent = completion(content, !!photo);
  const published = preview === "published";
  const person: PublicBio = {
    ...publicFields(
      published && d.published ? d.published : content,
      d.options.show_links,
    ),
    ...d.options,
    photo: published ? d.publishedPhoto : photo,
    students: d.students,
    courseCount,
  };
  const settingsDirty = Object.keys(settings).some(
    (key) => settings[key as keyof Options] !== d.options[key as keyof Options],
  );
  const dirty =
    image !== undefined || keys.some((k) => content[k] !== d.content[k]);
  async function send(action: string, values: Record<string, unknown>) {
    if (busy) return;
    if (action !== "settings" && settingsDirty) {
      setError(
        t(
          "احفظ إعدادات النشر أو أعدها أولاً",
          "Save or reset the publication settings first",
        ),
      );
      return;
    }
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/teaching", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "public." + action,
          version: d.version,
          ...(d.admin ? { teacher: d.teacher, context: "admin" } : {}),
          ...values,
        }),
      });
      if (!response.ok)
        throw Error(
          (await response.json().catch(() => null))?.error ||
            t(
              "تعذر الحفظ، راجع صلاحياتك وحاول مجددًا",
              "Save failed. Check your session and retry.",
            ),
        );
      window.location.reload();
    } catch (e) {
      setBusy(false);
      setError(e instanceof Error ? e.message : "Error");
    }
  }
  const review = (status: string) =>
    send("review", { revision: d.revision, feedback, status });
  function upload(file: File | undefined) {
    if (!file) return;
    setError("");
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 350 * 1024
    ) {
      setError(
        t(
          "اختر صورة صالحة لا تتجاوز ٣٥٠ كيلوبايت",
          "Choose a valid image up to 350 KB",
        ),
      );
      return;
    }
    const reader = new FileReader();
    setBusy(true);
    reader.onload = () => setImage(String(reader.result));
    reader.onerror = () =>
      setError(t("تعذر قراءة الصورة", "Cannot read image"));
    reader.onloadend = () => setBusy(false);
    reader.readAsDataURL(file);
  }
  function toggle(which: "draft" | "published") {
    setPreview(preview === which ? null : which);
  }
  const date = (value: Date) =>
    new Date(value).toLocaleString(en ? "en-GB" : "ar-EG", {
      timeZone: "Africa/Cairo",
    });
  const status = (key: string) => statuses[key]?.[i] || key;
  const label = (key: Key) => fields[key][i];
  return (
    <div className={s.editor}>
      <section className={s.tool}>
        <div className={s.toolbar}>
          <span className="course-tag">{status(d.status)}</span>
          <strong>
            {d.live ? t("منشور", "Live") : t("غير ظاهر للعامة", "Private")}
          </strong>
          {d.live && (
            <Link
              href={"/instructors/" + d.options.slug + (en ? "?lang=en" : "")}
              target="_blank"
              rel="noopener"
            >
              {t("فتح الملف العام", "View public profile")} ↗
            </Link>
          )}
        </div>
        <label>
          {t("اكتمال الملف", "Profile completion")} · {percent}%
          <progress value={percent} max="100" />
        </label>
        {pending && !d.admin && (
          <p>
            {t(
              "نسختك قيد المراجعة. يمكنك تعديلها بعد قرار الإدارة.",
              "Your proposal is in review. Editing resumes after the decision.",
            )}
          </p>
        )}
        {d.feedback && (
          <p>
            <b>{t("ملاحظات الإدارة", "Feedback")}</b> · {d.feedback}
          </p>
        )}
        <div className={s.actions}>
          <button
            type="button"
            aria-expanded={preview === "draft"}
            onClick={() => toggle("draft")}
          >
            {t("معاينة المقترح", "Preview proposal")}
          </button>
          {d.published && (
            <button
              type="button"
              aria-expanded={published}
              onClick={() => toggle("published")}
            >
              {t("معاينة النسخة المعتمدة", "Preview approved")}
            </button>
          )}
        </div>
        {preview && (
          <div className={s.preview}>
            <ProfileView person={person} preview en={en}>
              {children}
            </ProfileView>
          </div>
        )}
      </section>
      {error && (
        <p
          className={s.error}
          tabIndex={-1}
          ref={focusError}
          key={error}
          role="alert"
        >
          {error}
        </p>
      )}
      {pending && d.admin && (
        <section className={s.tool}>
          <h2>{t("مراجعة النسخة المقترحة", "Review proposal")}</h2>
          <div className={s.compare}>
            <strong>{t("المعتمد", "Approved")}</strong>
            <strong>{t("المقترح", "Proposed")}</strong>
            {[d.publishedPhoto, d.photo].map((src, index) => (
              <div key={index}>
                {src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={src}
                    alt={t("الصورة", "Portrait")}
                    width={100}
                    height={100}
                  />
                ) : (
                  "—"
                )}
              </div>
            ))}
            {keys.map((k) => (
              <div className={s.pair} key={k}>
                <b>{label(k)}</b>
                <p dir="auto">{d.published?.[k] || "—"}</p>
                <p
                  dir="auto"
                  className={
                    d.published?.[k] !== content[k] ? s.changed : undefined
                  }
                >
                  {content[k] || "—"}
                </p>
              </div>
            ))}
          </div>
          <label>
            {t(
              "ملاحظات للمحاضر (مطلوبة للتعديل أو الرفض)",
              "Feedback (required for changes or rejection)",
            )}
            <textarea
              maxLength={1500}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
            />
          </label>
          <div className={s.actions}>
            <button disabled={busy} onClick={() => review("approved")}>
              {t("اعتماد النسخة", "Approve revision")}
            </button>
            <button
              type="button"
              disabled={busy || !feedback.trim()}
              onClick={() => review("changes")}
            >
              {t("طلب تعديلات", "Request changes")}
            </button>
            <button
              type="button"
              disabled={busy || !feedback.trim()}
              onClick={() => review("rejected")}
            >
              {t("رفض", "Reject")}
            </button>
          </div>
        </section>
      )}
      {!pending && (
        <section className={s.tool}>
          <h2>{t("بيانات الملف العام", "Public information")}</h2>
          <p>
            {t(
              "الحقول المميزة بنجمة مطلوبة للمراجعة. اكتب فقط ما تريد نشره.",
              "Fields marked * are required for review. Enter only information intended for publication.",
            )}
          </p>
          <fieldset disabled={busy}>
            <label>
              {t("الصورة الشخصية", "Portrait")} · JPEG / PNG / WebP · ≥ 96 px ·
              ≤ 16 MP · ≤ 350 KB
              <input
                type="file"
                accept="image/jpeg,image/webp,image/png"
                onChange={(e) => {
                  upload(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            {photo && (
              <div className={s.actions}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo}
                  alt={t("الصورة الحالية", "Current portrait")}
                  width={96}
                  height={96}
                />
                <button type="button" onClick={() => setImage(null)}>
                  {t("حذف الصورة", "Remove portrait")}
                </button>
              </div>
            )}
            <div className={s.inputs}>
              {keys.map((k) => {
                const multiline =
                  sections.includes(k) || k === "intro" || k === "skills";
                const props = {
                  name: k,
                  value: content[k],
                  maxLength: fields[k][2],
                  dir: links.includes(k) ? "ltr" : "auto",
                  required: required.includes(k),
                  onChange: (
                    e: React.ChangeEvent<
                      HTMLInputElement | HTMLTextAreaElement
                    >,
                  ) => setContent({ ...content, [k]: e.target.value }),
                };
                return (
                  <label key={k} className={multiline ? s.wide : undefined}>
                    {label(k)} {props.required ? "*" : ""}
                    {multiline ? (
                      <textarea {...props} rows={k === "about" ? 6 : 3} />
                    ) : (
                      <input
                        {...props}
                        type={links.includes(k) ? "url" : "text"}
                        placeholder={links.includes(k) ? "https://" : ""}
                      />
                    )}
                    {invalid.includes(k) && (
                      <small role="alert">
                        {t(
                          "أدخل رابط HTTPS صالحًا للموقع",
                          "Use a valid HTTPS link for this site",
                        )}
                      </small>
                    )}
                  </label>
                );
              })}
            </div>
            <p>
              {t(
                "الروابط تظهر بعد موافقة الإدارة وتفعيلها. لا تتأثر النسخة المنشورة بحفظ المسودة أو إرسالها.",
                "Links need approval and must be enabled. Saving or submitting never replaces a live profile.",
              )}
            </p>
            {missing.length > 0 && (
              <p>
                {t("أكمل قبل الإرسال", "Complete before submitting")} ·{" "}
                {missing.map(label).join("، ")}
              </p>
            )}
            <div className={s.actions}>
              <button
                type="button"
                disabled={!!invalid.length}
                onClick={() => send("save", { content, image })}
              >
                {t("حفظ مسودة", "Save draft")}
              </button>
              <button
                disabled={!!missing.length || !!invalid.length}
                onClick={() => send("submit", { content, image })}
              >
                {t("إرسال للمراجعة", "Submit for review")}
              </button>
            </div>
          </fieldset>
        </section>
      )}
      {d.admin && (
        <section className={s.tool}>
          <h2>{t("إعدادات النشر", "Publication settings")}</h2>
          <p>
            {t(
              "الظهور يتطلب حسابًا نشطًا ونسخة معتمدة. الأولوية للرقم الأصغر. تعرض الرئيسية أول ثلاثة محاضرين مميزين.",
              "Visibility requires active membership and approval. Lower priorities appear first. The homepage features the first three.",
            )}
          </p>
          <div className={s.inputs}>
            <label>
              {t("رابط الملف", "Profile slug")} · /instructors/
              <input
                dir="ltr"
                value={settings.slug}
                maxLength={96}
                onChange={(e) =>
                  setSettings({ ...settings, slug: e.target.value })
                }
              />
            </label>
            <label>
              {t("ترتيب العرض", "Display priority")}
              <input
                type="number"
                min="0"
                max="99999"
                value={settings.priority}
                onChange={(e) =>
                  setSettings({ ...settings, priority: Number(e.target.value) })
                }
              />
            </label>
            {(Object.keys(options) as Flag[]).map((k) => (
              <label key={k}>
                <input
                  type="checkbox"
                  disabled={k === "visible" && !d.published}
                  checked={settings[k]}
                  onChange={(e) =>
                    setSettings({ ...settings, [k]: e.target.checked })
                  }
                />{" "}
                {options[k][i]}
              </label>
            ))}
          </div>
          {dirty && (
            <p>{t("احفظ تعديلات الملف أولاً", "Save profile edits first")}</p>
          )}
          {settingsDirty && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setSettings(d.options)}
            >
              {t("إعادة الإعدادات", "Reset settings")}
            </button>
          )}
          <button
            disabled={busy || dirty || !!feedback}
            onClick={() => send("settings", settings)}
          >
            {t("حفظ إعدادات النشر", "Save publication settings")}
          </button>
        </section>
      )}
      <section className={s.tool}>
        <h2>{t("سجل النسخ والملاحظات", "Revisions & feedback")}</h2>
        {d.history.length === 0 && (
          <p>{t("لم تُحفظ أي نسخة بعد", "No revisions yet")}</p>
        )}
        {d.history.map((r) => (
          <details key={r.id}>
            <summary>
              #{r.id} · {status(r.status)} · {date(r.created)}
            </summary>
            {r.feedback && <p>{r.feedback}</p>}
            {r.reviewed && (
              <p>
                {t("تاريخ المراجعة", "Reviewed")} · {date(r.reviewed)}
              </p>
            )}
            {keys.map(
              (k) =>
                r.content[k] && (
                  <p key={k}>
                    <strong>{label(k)}</strong> · {r.content[k]}
                  </p>
                ),
            )}
          </details>
        ))}
        {d.admin && (
          <details>
            <summary>{t("سجل الإجراءات", "Audit history")}</summary>
            {d.events.map((e, index) => (
              <details key={index}>
                <summary>
                  {date(e.created)} · {e.actor} · {e.action}
                </summary>
                <pre dir="ltr">{JSON.stringify(e.detail, null, 2)}</pre>
              </details>
            ))}
          </details>
        )}
      </section>
    </div>
  );
}
