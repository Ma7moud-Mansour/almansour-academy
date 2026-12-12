"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { post } from "../campus/form";

type Data = Record<string, unknown>;
const endpoint = "/api/teaching";
type Preview = {
  period: string;
  digest: string;
  missing: number[];
  drafts: number;
  ready: boolean;
  overhead: number;
  lines: {
    receipt: number;
    teacher: number;
    expenses: number;
    earnings: number;
    commission: number;
    cash: number;
    fees: number;
    ambassador: number;
    loss: number;
    subsidy: number;
    referral_shift: number;
  }[];
};
export function Action({
  title,
  action,
  admin = false,
  hidden = {},
  children,
  confirm,
  open = false,
}: {
  title: string;
  action: string;
  admin?: boolean;
  hidden?: Data;
  children?: ReactNode;
  confirm?: string;
  open?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [msg, setMsg] = useState(""),
    [preview, setPreview] = useState<Preview | null>(null);
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || (confirm && !window.confirm(confirm))) return;
    const form = new FormData(e.currentTarget);
    const body: Data = {
      ...Object.fromEntries(form),
      ...hidden,
      action,
      context: admin ? "admin" : "teacher",
    };
    if (action === "submit") {
      const fields = [
        "id",
        "module",
        "title",
        "minutes",
        "video",
        "attachment",
        "text",
      ];
      if (form.has("lesson.module"))
        body.lessons = form
          .getAll("lesson.module")
          .map((_, i) =>
            Object.fromEntries(
              fields.map((k) => [k, form.getAll("lesson." + k)[i]]),
            ),
          );
      body.action =
        (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
        "draft"
          ? "draft"
          : "submit";
    }
    const key = ["payout", body.teacher, body.period, body.amount].join("/");
    if (action === "reserve")
      try {
        body.requestKey = sessionStorage.getItem(key) ?? crypto.randomUUID();
        sessionStorage.setItem(key, String(body.requestKey));
      } catch {
        setMsg("تعذر حفظ معرّف الحجز. فعّل تخزين الجلسة قبل المتابعة.");
        return;
      }
    setBusy(true);
    setMsg("");
    setPreview(null);
    try {
      const data = await post(endpoint, body);
      if (action === "reserve") sessionStorage.removeItem(key);
      if (action === "export") {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(
          new Blob([JSON.stringify(data, null, 2)], {
            type: "application/json",
          }),
        );
        link.download = "academy-EGP-piastres.json";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      } else if (action === "preview") setPreview(data);
      else {
        setMsg(
          data.invite
            ? (data.emailed
                ? "تم إرسال الدعوة بالبريد الإلكتروني ✓"
                : "تم إنشاء الدعوة، لكن تعذر تأكيد إرسال البريد. انسخ الرابط وشاركه مع المحاضر مباشرة.") +
                "\n" +
                location.origin +
                data.invite
            : "تم الحفظ ✓",
        );
        if (action === "close") location.reload();
        else router.refresh();
      }
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "تعذر الحفظ");
    } finally {
      setBusy(false);
    }
  }
  const form = (
    <>
      <form className="campus-form" onSubmit={send}>
        {children}
        <div className="campus-actions">
          <button className="campus-btn" disabled={busy}>
            {busy ? "…" : title}
          </button>
          {action === "submit" && hidden.kind === "content" && (
            <button className="campus-btn" value="draft" disabled={busy}>
              حفظ مسودة
            </button>
          )}
        </div>
        {msg && (
          <output
            dir="auto"
            style={{ overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}
          >
            {msg}
          </output>
        )}
      </form>
      {preview && (
        <section className="teaching-preview">
          <h3 style={{ margin: 0 }}>{preview.period} · المعاينة بالجنيه</h3>
          <div className="teaching-preview-stats">
            <div className="teaching-preview-stat">
              <small>تكلفة على المنصة</small>
              <strong>{preview.overhead / 100} ج.م</strong>
            </div>
            <div className="teaching-preview-stat">
              <small>مصروفات معلقة</small>
              <strong>{preview.drafts}</strong>
            </div>
            <div className="teaching-preview-stat">
              <small>طلبات بلا رسوم موثقة</small>
              <strong>{preview.missing.join(", ") || "لا يوجد"}</strong>
            </div>
          </div>
          {preview.lines.length > 0 && (
            <div className="campus-table" tabIndex={0}>
              <table>
                <thead>
                  <tr>
                    <th scope="col">الطلب</th>
                    <th scope="col">المحاضر</th>
                    <th scope="col">التحصيل</th>
                    <th scope="col">رسوم الدفع</th>
                    <th scope="col">السفير</th>
                    <th scope="col">المصروف</th>
                    <th scope="col">العمولة</th>
                    <th scope="col">المستحق</th>
                    <th scope="col">تعديل التمويل</th>
                    <th scope="col">العجز</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.lines.map((l) => (
                    <tr key={l.receipt}>
                      <td>#{l.receipt}</td>
                      <td>#{l.teacher}</td>
                      <td>{l.cash / 100}</td>
                      <td>{l.fees / 100}</td>
                      <td>{l.ambassador / 100}</td>
                      <td>{l.expenses / 100}</td>
                      <td>{l.commission / 100}</td>
                      <td><strong>{l.earnings / 100}</strong></td>
                      <td>{(l.subsidy + l.referral_shift) / 100}</td>
                      <td>{l.loss / 100}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {preview.ready ? (
            <Action
              admin
              title="إقفال الشهر"
              action="close"
              hidden={{ period: preview.period, digest: preview.digest }}
              confirm="سيتم تثبيت كل كشوف الشهر ولا يمكن تعديلها. متابعة؟"
              open
            >
              <label>
                <input required type="checkbox" name="reconciled" value="yes" />
                راجعت الإيصالات والرسوم والاستردادات والمصروفات
              </label>
            </Action>
          ) : (
            <p className="campus-empty">
              يلزم انتهاء الشهر ومراجعة كل المدخلات قبل الإقفال.
            </p>
          )}
        </section>
      )}
    </>
  );
  return open ? (
    form
  ) : (
    <details className="teaching-action">
      <summary>{title}</summary>
      {form}
    </details>
  );
}
export type Lesson = {
  id?: number;
  module?: string;
  title?: string;
  minutes?: number;
  video?: string;
  attachment?: string;
  text?: string;
};
export function Lessons({ initial }: { initial: Lesson[] }) {
  const [rows, setRows] = useState(
    (initial.length ? initial : [{}]).map((lesson, i) => ({
      lesson,
      key: String(i),
    })),
  );
  return (
    <>
      {rows.map(({ lesson: l, key }, i) => (
        <fieldset key={key}>
          <legend>محاضرة {i + 1}</legend>
          <input type="hidden" name="lesson.id" value={l.id || ""} />
          <label>
            الوحدة
            <input required name="lesson.module" defaultValue={l.module} />
          </label>
          <label>
            عنوان المحاضرة
            <input required name="lesson.title" defaultValue={l.title} />
          </label>
          <label>
            الدقائق
            <input
              required
              type="number"
              min="0"
              name="lesson.minutes"
              defaultValue={l.minutes ?? 0}
            />
          </label>
          <label>
            رابط فيديو HTTPS مصرّح به
            <input
              type="url"
              name="lesson.video"
              defaultValue={l.video || ""}
            />
          </label>
          <label>
            رابط المرفق HTTPS
            <input
              type="url"
              name="lesson.attachment"
              defaultValue={l.attachment || ""}
            />
          </label>
          <label>
            محتوى الدرس
            <textarea name="lesson.text" defaultValue={l.text || ""} />
          </label>
          {!l.id && rows.length > 1 && (
            <button
              type="button"
              onClick={() => setRows(rows.filter((r) => r.key !== key))}
            >
              حذف الدرس الجديد
            </button>
          )}
        </fieldset>
      ))}
      <button
        type="button"
        className="campus-btn"
        onClick={() =>
          setRows([...rows, { lesson: {}, key: crypto.randomUUID() }])
        }
      >
        إضافة محاضرة
      </button>
    </>
  );
}
