"use client";
import ConfirmDialog from "../confirm-dialog";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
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
type Notice = { text: string; href?: string };
export function OperationNotice({ en }: { en: boolean }) {
  const [notice, setNotice] = useState<Notice>();
  useEffect(() => {
    function receive(event: Event) {
      setNotice((event as CustomEvent<Notice>).detail);
    }
    window.addEventListener("teaching-complete", receive);
    return () => window.removeEventListener("teaching-complete", receive);
  }, []);
  return notice ? (
    <aside role="status" className="teaching-notice">
      {notice.text}{" "}
      {notice.href && (
        <a href={notice.href}>{en ? "View requests" : "متابعة الطلب"}</a>
      )}
      <button type="button" onClick={() => setNotice(undefined)}>
        {en ? "Dismiss" : "إغلاق"}
      </button>
    </aside>
  ) : null;
}
export function PriceShortcut({ en }: { en: boolean }) {
  return (
    <button
      className="campus-alt"
      type="button"
      onClick={(e) => {
        const target = e.currentTarget.closest("details")?.nextElementSibling;
        if (
          target instanceof HTMLDetailsElement &&
          target.dataset.kind === "price"
        ) {
          target.open = true;
          target
            .querySelector<HTMLInputElement>('input[name="price"]')
            ?.focus();
        }
      }}
    >
      {en ? "Open price request" : "فتح طلب تغيير السعر"}
    </button>
  );
}
export function Action({
  title,
  action,
  admin = false,
  hidden = {},
  children,
  confirm,
  open = false,
  en = false,
  context = "",
  balance,
  draftOwner,
}: {
  title: string;
  action: string;
  admin?: boolean;
  hidden?: Data;
  children?: ReactNode;
  confirm?: string;
  open?: boolean;
  en?: boolean;
  context?: string;
  balance?: number;
  draftOwner?: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [msg, setMsg] = useState(""),
    [preview, setPreview] = useState<Preview | null>(null);
  const [prompt, setPrompt] = useState(""),
    [dirty, setDirty] = useState(false);
  const pending = useRef<(() => Promise<void>) | null>(null);
  const draft =
    action === "submit" && hidden.kind === "content" && draftOwner
      ? "ema-course:" + draftOwner + ":" + hidden.course + ":" + hidden.version
      : "";
  const t = (ar: string, english: string) => (en ? english : ar);
  const fmt = (v: number) =>
    new Intl.NumberFormat(en ? "en-EG" : "ar-EG", {
      style: "currency",
      currency: "EGP",
    }).format(v / 100);
  useEffect(() => {
    if (!draft || !dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draft, dirty]);
  function local(form: HTMLFormElement, restore: boolean) {
    try {
      if (restore) {
        const saved = sessionStorage.getItem(draft);
        if (!saved) {
          setMsg(t("لا توجد مسودة في التبويب", "No draft in this tab"));
          return;
        }
        const entries = JSON.parse(saved) as [string, string][];
        const lessons: Lesson[] = [];
        for (const [key, value] of entries) {
          if (key.startsWith("lesson.")) {
            const field = key.slice(7);
            if (field === "id")
              lessons.push(value ? { id: Number(value) } : {});
            else Object.assign(lessons.at(-1)!, { [field]: value });
          } else {
            const el = form.elements.namedItem(key);
            if (
              (el instanceof HTMLInputElement ||
                el instanceof HTMLTextAreaElement) &&
              !el.readOnly
            )
              el.value = value;
          }
        }
        form.dispatchEvent(
          new CustomEvent("restore-lessons", { detail: lessons }),
        );
        setMsg(t("تم استرجاع المسودة المحلية", "Local draft restored"));
      } else {
        sessionStorage.setItem(draft, JSON.stringify([...new FormData(form)]));
        setMsg(
          t("حُفظ في هذا التبويب فقط", "Saved only in this tab") +
            " · " +
            new Date().toLocaleTimeString(en ? "en-GB" : "ar-EG"),
        );
      }
      setDirty(false);
    } catch {
      setMsg(t("تعذر استخدام مسودة التبويب", "Tab draft unavailable"));
    }
  }
  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || prompt) return;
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
    const run = async () => {
      const key = ["payout", body.teacher, body.period, body.amount].join("/");
      if (action === "reserve")
        try {
          body.requestKey = sessionStorage.getItem(key) ?? crypto.randomUUID();
          sessionStorage.setItem(key, String(body.requestKey));
        } catch {
          setMsg(
            t(
              "تعذر حفظ معرّف الحجز. فعّل تخزين الجلسة قبل المتابعة.",
              "Enable session storage to reserve a payout.",
            ),
          );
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
                  ? t(
                      "تم إرسال الدعوة بالبريد الإلكتروني ✓",
                      "Invitation sent by email ✓",
                    )
                  : t(
                      "تم إنشاء الدعوة، لكن تعذر تأكيد إرسال البريد. انسخ الرابط وشاركه مع المحاضر مباشرة.",
                      "Invitation created. Email delivery could not be confirmed. Copy the link to share directly.",
                    )) +
                  "\n" +
                  location.origin +
                  data.invite
              : t("تم الحفظ ✓", "Saved ✓"),
          );
          if (draft) {
            setDirty(false);
            try {
              sessionStorage.removeItem(draft);
            } catch {}
          }
          const result =
            body.action === "draft"
              ? t("حُفظت المسودة على المنصة", "Server draft saved")
              : action === "submit"
                ? title + " · " + t("أُرسل للمراجعة", "Sent for review")
                : action === "review"
                  ? t("سُجّل قرار المراجعة", "Review decision recorded")
                  : title + " · " + t("تم الحفظ", "Saved");
          const notice: Notice = {
            text:
              result +
              " · " +
              new Date().toLocaleTimeString(en ? "en-GB" : "ar-EG"),
          };
          if (action === "submit")
            notice.href =
              (admin ? "/control/teaching" : "/instructor") +
              "?tab=requests&lang=" +
              (en ? "en" : "ar") +
              (data.course ? "&course=" + data.course : "");
          window.dispatchEvent(
            new CustomEvent("teaching-complete", { detail: notice }),
          );
          if (action === "close") location.reload();
          else router.refresh();
        }
      } catch (err) {
        setMsg(
          err instanceof Error ? err.message : t("تعذر الحفظ", "Save failed"),
        );
      } finally {
        setBusy(false);
      }
    };
    if (!confirm) {
      void run();
      return;
    }
    const info = [
      context,
      ...Array.from(e.currentTarget.elements).flatMap((el) => {
        if (
          !(
            el instanceof HTMLInputElement ||
            el instanceof HTMLSelectElement ||
            el instanceof HTMLTextAreaElement
          ) ||
          !el.name ||
          !el.value
        )
          return [];
        const value =
          el instanceof HTMLSelectElement
            ? (el.selectedOptions[0]?.text ?? el.value)
            : el.value;
        return [
          (el.labels?.[0]?.firstChild?.textContent?.trim() || el.name) +
            " · " +
            value,
        ];
      }),
    ];
    if (balance != null) {
      const cents = Math.round(Number(body.amount) * 100);
      if (!Number.isFinite(cents) || cents <= 0 || cents > balance) {
        setMsg(
          t("راجع المبلغ ورصيد الشهر", "Check the amount and monthly balance"),
        );
        return;
      }
      info.push(
        t("الرصيد الشهري", "Monthly balance") +
          " " +
          fmt(balance) +
          (en ? " → " : " ← ") +
          fmt(balance - cents),
      );
    }
    if (
      action === "transfer" &&
      body.status === "paid" &&
      !String(body.reference || "").trim()
    ) {
      setMsg(t("أدخل مرجع التحويل", "Enter payment reference"));
      return;
    }
    pending.current = run;
    setPrompt([...info, confirm].filter(Boolean).join("\n"));
  }
  const form = (
    <>
      <ConfirmDialog
        open={!!prompt}
        en={en}
        title={title}
        message={prompt}
        busy={busy}
        onCancel={() => {
          pending.current = null;
          setPrompt("");
        }}
        onConfirm={() => {
          const run = pending.current;
          pending.current = null;
          setPrompt("");
          void run?.();
        }}
      />
      <form
        className="campus-form"
        onSubmit={send}
        onChange={() => {
          if (draft) setDirty(true);
          if (action === "preview") setPreview(null);
        }}
      >
        {children}
        <div className="campus-actions">
          <button className="campus-btn" disabled={busy}>
            {busy ? title + " · " + t("جارٍ التنفيذ…", "Working…") : title}
          </button>
          {action === "submit" && hidden.kind === "content" && (
            <>
              <button className="campus-alt" value="draft" disabled={busy}>
                {t("حفظ مسودة", "Save draft")}
              </button>
              {draft && (
                <>
                  <button
                    className="campus-alt"
                    type="button"
                    disabled={busy}
                    onClick={(e) => local(e.currentTarget.form!, false)}
                  >
                    {t("حفظ مؤقت هنا", "Save in tab")}
                  </button>
                  <button
                    className="campus-alt"
                    type="button"
                    disabled={busy}
                    onClick={(e) => {
                      if (
                        !dirty ||
                        window.confirm(
                          t(
                            "استبدال التعديلات الحالية؟",
                            "Replace current edits?",
                          ),
                        )
                      )
                        local(e.currentTarget.form!, true);
                    }}
                  >
                    {t("استرجاع المؤقت", "Restore tab draft")}
                  </button>
                </>
              )}
            </>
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
          <h3 style={{ margin: 0 }}>
            {preview.period} · {t("المعاينة بالجنيه", "Preview in EGP")}
          </h3>
          <div className="teaching-preview-stats">
            <div className="teaching-preview-stat">
              <small>{t("تكلفة على المنصة", "Platform costs")}</small>
              <strong>{fmt(preview.overhead)}</strong>
            </div>
            <div className="teaching-preview-stat">
              <small>{t("مصروفات معلقة", "Pending expenses")}</small>
              <strong>
                <a
                  href={
                    "/control/teaching?tab=expenses&status=draft&period=" +
                    preview.period +
                    "&lang=" +
                    (en ? "en" : "ar")
                  }
                >
                  {preview.drafts}
                </a>
              </strong>
            </div>
            <div className="teaching-preview-stat">
              <small>{t("طلبات بلا رسوم موثقة", "Unverified fees")}</small>
              <strong>
                {preview.missing.length
                  ? preview.missing.map((receipt) => (
                      <a
                        key={receipt}
                        href={
                          "/control/teaching?tab=reconcile&status=missing_fee&period=" +
                          preview.period +
                          "&search=" +
                          receipt +
                          "&lang=" +
                          (en ? "en" : "ar")
                        }
                      >
                        {" "}
                        #{receipt}{" "}
                      </a>
                    ))
                  : t("لا يوجد", "None")}
              </strong>
            </div>
          </div>
          <p>
            {t("إجمالي المستحقات", "Total earnings")} ·{" "}
            {fmt(preview.lines.reduce((v, l) => v + l.earnings, 0))}
          </p>
          {preview.lines.length > 0 && (
            <div className="campus-table" tabIndex={0}>
              <table>
                <thead>
                  <tr>
                    <th scope="col">{t("الطلب", "Receipt")}</th>
                    <th scope="col">{t("المحاضر", "Instructor")}</th>
                    <th scope="col">{t("التحصيل", "Collected")}</th>
                    <th scope="col">{t("رسوم الدفع", "Fees")}</th>
                    <th scope="col">{t("السفير", "Ambassador")}</th>
                    <th scope="col">{t("المصروف", "Costs")}</th>
                    <th scope="col">{t("العمولة", "Commission")}</th>
                    <th scope="col">{t("المستحق", "Earnings")}</th>
                    <th scope="col">
                      {t("تعديل التمويل", "Funding adjustment")}
                    </th>
                    <th scope="col">{t("العجز", "Loss")}</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.lines.map((l) => (
                    <tr key={l.receipt}>
                      <td>#{l.receipt}</td>
                      <td>#{l.teacher}</td>
                      <td>{fmt(l.cash)}</td>
                      <td>{fmt(l.fees)}</td>
                      <td>{fmt(l.ambassador)}</td>
                      <td>{fmt(l.expenses)}</td>
                      <td>{fmt(l.commission)}</td>
                      <td>
                        <strong>{fmt(l.earnings)}</strong>
                      </td>
                      <td>{fmt(l.subsidy + l.referral_shift)}</td>
                      <td>{fmt(l.loss)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {preview.ready ? (
            <Action
              admin
              en={en}
              title={t("إقفال الشهر", "Close month")}
              action="close"
              hidden={{ period: preview.period, digest: preview.digest }}
              confirm={t(
                "سيتم تثبيت كل كشوف الشهر ولا يمكن تعديلها. متابعة؟",
                "Closing this month permanently finalizes its statements. Continue?",
              )}
              open
            >
              <label>
                <input required type="checkbox" name="reconciled" value="yes" />
                {t(
                  "راجعت الإيصالات والرسوم والاستردادات والمصروفات",
                  "I checked receipts, fees, refunds and expenses",
                )}
              </label>
            </Action>
          ) : (
            <p className="campus-empty">
              {t(
                "يلزم انتهاء الشهر ومراجعة كل المدخلات قبل الإقفال.",
                "Wait for month end and review all inputs before closing.",
              )}
            </p>
          )}
        </section>
      )}
    </>
  );
  return open ? (
    form
  ) : (
    <details className="teaching-action" data-kind={String(hidden.kind || "")}>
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
export function Lessons({
  initial,
  en = false,
}: {
  initial: Lesson[];
  en?: boolean;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [rows, setRows] = useState(
    (initial.length ? initial : [{}]).map((lesson, i) => ({
      lesson,
      key: String(i),
    })),
  );
  useEffect(() => {
    const form = ref.current?.form;
    function restore(e: Event) {
      setRows(
        (e as CustomEvent<Lesson[]>).detail.map((lesson) => ({
          lesson,
          key: crypto.randomUUID(),
        })),
      );
    }
    form?.addEventListener("restore-lessons", restore);
    return () => form?.removeEventListener("restore-lessons", restore);
  }, []);
  return (
    <>
      {rows.map(({ lesson: l, key }, i) => (
        <fieldset key={key}>
          <legend>
            {en ? "Lesson" : "محاضرة"} {i + 1}
          </legend>
          <input type="hidden" name="lesson.id" value={l.id || ""} />
          <label>
            {en ? "Module" : "الوحدة"}
            <input required name="lesson.module" defaultValue={l.module} />
          </label>
          <label>
            {en ? "Lesson title" : "عنوان المحاضرة"}
            <input required name="lesson.title" defaultValue={l.title} />
          </label>
          <label>
            {en ? "Minutes" : "الدقائق"}
            <input
              required
              type="number"
              min="0"
              name="lesson.minutes"
              defaultValue={l.minutes ?? 0}
            />
          </label>
          <label>
            {en ? "Authorized HTTPS video URL" : "رابط فيديو HTTPS مصرّح به"}
            <input
              type="url"
              name="lesson.video"
              defaultValue={l.video || ""}
            />
          </label>
          <label>
            {en ? "HTTPS attachment URL" : "رابط المرفق HTTPS"}
            <input
              type="url"
              name="lesson.attachment"
              defaultValue={l.attachment || ""}
            />
          </label>
          <label>
            {en ? "Lesson content" : "محتوى الدرس"}
            <textarea name="lesson.text" defaultValue={l.text || ""} />
          </label>
          {!l.id && rows.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                setRows(rows.filter((r) => r.key !== key));
                e.currentTarget.form?.dispatchEvent(
                  new Event("input", { bubbles: true }),
                );
              }}
            >
              {en ? "Remove new lesson" : "حذف الدرس الجديد"}
            </button>
          )}
        </fieldset>
      ))}
      <button
        type="button"
        className="campus-btn"
        ref={ref}
        onClick={() =>
          setRows([...rows, { lesson: {}, key: crypto.randomUUID() }])
        }
      >
        {en ? "Add lesson" : "إضافة محاضرة"}
      </button>
    </>
  );
}

export function PromoFields({ initial, en }: { initial: Data; en: boolean }) {
  const [fixed, setFixed] = useState(!!initial.fixed);
  return (
    <>
      <label>
        {en
          ? "EM followed by 3–24 letters (A–Z) or digits"
          : "EM ثم ٣–٢٤ حرفًا إنجليزيًا أو رقمًا"}
        <input
          name="code"
          required
          dir="ltr"
          pattern="[Ee][Mm][a-zA-Z0-9]{3,24}"
          defaultValue={String(initial.code || "")}
        />
      </label>
      <label>
        {en ? "Discount type" : "نوع الخصم"}
        <select
          name="mode"
          value={fixed ? "fixed" : "percentage"}
          onChange={(e) => setFixed(e.target.value === "fixed")}
        >
          <option value="percentage">{en ? "Percent" : "نسبة"}</option>
          <option value="fixed">{en ? "Fixed" : "قيمة ثابتة"}</option>
        </select>
      </label>
      <label>
        {en ? "Discount" : "الخصم"} {fixed ? "EGP" : "%"}
        <input
          key={String(fixed)}
          type="number"
          name="discount"
          step=".01"
          min=".01"
          max={fixed ? undefined : 99.99}
          required
          defaultValue={
            initial.discount && initial.fixed === fixed
              ? Number(initial.discount) / 100
              : ""
          }
        />
      </label>
    </>
  );
}
