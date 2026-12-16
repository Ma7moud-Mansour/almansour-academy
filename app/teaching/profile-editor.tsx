"use client";
import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { DetailValues } from "../detail-values";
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
import {
  originalMaxMB,
  originalMaxMP,
  portraitMinSide,
  preparePortrait,
} from "./portrait";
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
function Preview({
  children,
  close,
  en,
}: {
  children: React.ReactNode;
  close: () => void;
  en: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      aria-label={en ? "Profile preview" : "معاينة الملف"}
      ref={ref}
      onClose={close}
      className={s.preview}
    >
      <button type="button" onClick={() => ref.current?.close()}>
        {en ? "Return to editor" : "عودة للتحرير"}
      </button>
      {children}
    </dialog>
  );
}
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
  const router = useRouter();
  const lastField = useRef<HTMLElement | null>(null);
  const [content, setContent] = useState(d.content);
  const [image, setImage] = useState<string | null>();
  const [preparing, setPreparing] = useState(false);
  const [settings, setSettings] = useState<Options>(d.options);
  const [feedback, setFeedback] = useState("");
  const [preview, setPreview] = useState<"draft" | "published" | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [all, setAll] = useState(false);
  const pending = d.status === "pending",
    photo = image === undefined ? d.photo : image || "";
  const missing = required.filter((k) => !content[k].trim());
  const invalid = links.filter((k) => content[k] && !validLink(k, content[k]));
  const percent = completion(content, !!photo);
  const reason = !d.active
    ? t(
        "راجع نشاط عضوية التدريس وتفعيل البريد وحالة حساب الطالب المرتبط أولًا.",
        "Check teaching membership, linked account status and email verification first.",
      )
    : !d.published
      ? pending
        ? t(
            "النسخة تنتظر اعتماد الإدارة. الاعتماد وحده لا يفعّل الظهور.",
            "Awaiting approval. Visibility must be enabled separately.",
          )
        : t(
            "لا توجد نسخة معتمدة. أكمل البيانات وأرسلها للمراجعة أولًا.",
            "No approved version. Complete the proposal and submit it first.",
          )
      : !d.admin
        ? d.live
          ? t(
              "النسخة المعتمدة ظاهرة للعامة.",
              "Your approved profile is public.",
            )
          : t(
              "اعتمدت الإدارة الملف. تفعيل الظهور متاح لها من إعدادات النشر.",
              "Approved. An administrator can enable visibility in publication settings.",
            )
        : t(
            "يتحكم المفتاح في النسخة المعتمدة فقط. اختر الظهور واحفظ إعدادات النشر.",
            "Only the approved profile can go live. Enable visibility and save settings.",
          );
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
      router.refresh();
      setBusy(false);
    } catch (e) {
      setBusy(false);
      setError(e instanceof Error ? e.message : "Error");
    }
  }
  const review = (status: string) =>
    send("review", { revision: d.revision, feedback, status });
  async function upload(file: File | undefined) {
    if (!file || busy) return;
    setError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError(
        t(
          "اختر صورة بصيغة JPEG أو PNG أو WebP.",
          "Choose a JPEG, PNG or WebP image.",
        ),
      );
      return;
    }
    if (file.size > originalMaxMB * 1024 * 1024) {
      setError(
        t(
          `اختر صورة لا يتجاوز حجمها ${originalMaxMB} ميجابايت.`,
          `Choose an image up to ${originalMaxMB} MB.`,
        ),
      );
      return;
    }
    setBusy(true);
    setPreparing(true);
    try {
      const result = await preparePortrait(file);
      if (result === "tooSmall") {
        setError(
          t(
            `اختر صورة بعرض وارتفاع لا يقل كل منهما عن ${portraitMinSide} بكسل.`,
            `Choose an image at least ${portraitMinSide} pixels wide and tall.`,
          ),
        );
      } else if (result === "tooLarge") {
        setError(
          t(
            `اختر صورة بدقة لا تتجاوز ${originalMaxMP} ميجابكسل.`,
            `Choose an image up to ${originalMaxMP} megapixels.`,
          ),
        );
      } else {
        setImage(result);
      }
    } catch {
      setError(
        t(
          "تعذّر تجهيز الصورة. جرّب صورة أخرى.",
          "Cannot process this image. Try another one.",
        ),
      );
    } finally {
      setPreparing(false);
      setBusy(false);
    }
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
        <p className={s.steps}>
          {t(
            "مسودة ← إرسال للمراجعة ← اعتماد ← إظهار",
            "Draft → Submit → Approval → Visibility",
          )}
        </p>
        <p>
          {reason}{" "}
          {pending && d.admin ? (
            <a href="#review">{t("الانتقال للمراجعة", "Go to review")}</a>
          ) : !pending && !d.published ? (
            <a href="#edit">{t("إكمال البيانات", "Complete proposal")}</a>
          ) : null}{" "}
          {d.admin && (
            <a href="#publish">{t("إعدادات النشر", "Publication settings")}</a>
          )}
        </p>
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
          <Preview
            en={en}
            close={() => {
              setPreview(null);
              if (!published) lastField.current?.focus();
            }}
          >
            <ProfileView person={person} preview en={en}>
              {children}
            </ProfileView>
          </Preview>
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
          <h2 id="review">{t("مراجعة النسخة المقترحة", "Review proposal")}</h2>
          <button type="button" aria-pressed={all} onClick={() => setAll(!all)}>
            {all
              ? t("التغييرات فقط", "Changes only")
              : t("عرض كل الحقول", "Show all fields")}
          </button>
          <div className={s.compare}>
            <strong>{t("المعتمد", "Approved")}</strong>
            <strong>{t("المقترح", "Proposed")}</strong>
            {(all || d.publishedPhoto !== d.photo) &&
              [d.publishedPhoto, d.photo].map((src, index) => (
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
            {keys
              .filter((k) => all || (d.published?.[k] ?? "") !== content[k])
              .map((k) => (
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
          <h2 id="edit">{t("بيانات الملف العام", "Public information")}</h2>
          <p>
            {t(
              "الحقول المميزة بنجمة مطلوبة للمراجعة. اكتب فقط ما تريد نشره.",
              "Fields marked * are required for review. Enter only information intended for publication.",
            )}
          </p>
          <fieldset
            disabled={busy}
            onFocus={(e) => {
              if (e.target.matches("input,textarea"))
                lastField.current = e.target;
            }}
          >
            <label>
              {t("الصورة الشخصية", "Portrait")}
              <input
                type="file"
                aria-describedby="portrait-help"
                accept="image/jpeg,image/webp,image/png"
                onChange={(e) => {
                  upload(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <small id="portrait-help">
              <bdi dir="ltr">
                JPEG / PNG / WebP · {originalMaxMB} MB · {originalMaxMP} MP
              </bdi>
              {" · "}
              {t(
                `الحد الأدنى ${portraitMinSide} × ${portraitMinSide} بكسل. نضغط الصور الكبيرة تلقائيًا قبل الرفع.`,
                `Minimum ${portraitMinSide} × ${portraitMinSide} pixels. Large images are compressed automatically before upload.`,
              )}
            </small>
            {preparing && (
              <p role="status">{t("جارٍ تجهيز الصورة…", "Preparing image…")}</p>
            )}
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
              <button type="button" onClick={() => toggle("draft")}>
                {t("معاينة قبل الإرسال", "Preview before submitting")}
              </button>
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
          <h2 id="publish">{t("إعدادات النشر", "Publication settings")}</h2>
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
              <div key={k}>
                <label>
                  <input
                    type="checkbox"
                    aria-describedby={
                      k === "visible" ? "publish-hint" : undefined
                    }
                    disabled={
                      busy ||
                      (k === "visible" &&
                        !settings.visible &&
                        (!d.published || !d.active))
                    }
                    checked={settings[k]}
                    onChange={(e) =>
                      setSettings({ ...settings, [k]: e.target.checked })
                    }
                  />{" "}
                  {options[k][i]}
                </label>
                {k === "visible" && <small id="publish-hint">{reason}</small>}
              </div>
            ))}
          </div>
          {feedback && (
            <p>
              {t(
                "أرسل قرار المراجعة أو امسح التعليق أولًا",
                "Submit the decision or clear feedback first",
              )}
            </p>
          )}
          {dirty && (
            <p>{t("احفظ تعديلات الملف أولاً", "Save profile edits first")}</p>
          )}
          {settingsDirty && (
            <p role="status">
              {t(
                "احفظ الإعدادات أو أعدها قبل إرسال أي تعديل آخر",
                "Save or reset settings before other changes",
              )}
            </p>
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
                <DetailValues value={e.detail} en={en} />
              </details>
            ))}
          </details>
        )}
      </section>
    </div>
  );
}
