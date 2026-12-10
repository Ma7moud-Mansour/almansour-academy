"use client";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { label as localize } from "./labels";
import { useRouter } from "next/navigation";
import ConfirmDialog from "@/app/confirm-dialog";

export async function post(url: string, body: Record<string, unknown>) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

export function ActionForm({
  action,
  children,
  admin = false,
  label,
  confirmation,
  hidden = {},
  en = false,
  reset = false,
}: {
  action: string;
  children: ReactNode;
  admin?: boolean;
  label: string;
  confirmation?: string;
  hidden?: Record<string, string | number>;
  en?: boolean;
  reset?: boolean;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [key, setKey] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);

  async function executeSubmit(form: HTMLFormElement) {
    const data = Object.fromEntries(new FormData(form));
    const requestKey = key || crypto.randomUUID();
    setKey(requestKey);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const payload: Record<string, unknown> = {
        ...data,
        ...hidden,
        action,
        key: requestKey,
      };
      if (data.upload instanceof File && data.upload.size) {
        if (data.upload.size > 350000)
          throw new Error(
            en
              ? "Use an image under 350 KB."
              : "اختر صورة أصغر من ٣٥٠ كيلوبايت.",
          );
        const bytes = new Uint8Array(await data.upload.arrayBuffer());
        payload.image = btoa(
          Array.from(bytes, (b) => String.fromCharCode(b)).join(""),
        );
      }
      delete payload.upload;
      const r = await post(
        admin ? "/api/admin/campus" : "/api/campus",
        payload,
      );
      const result = String(r.message || "");
      setMessage(
        result.startsWith("/ambassadors/apply?invite=")
          ? location.origin + result
          : result || (en ? "Saved successfully." : "تم الحفظ بنجاح."),
      );
      setKey("");
      if (reset) form.reset();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (confirmation) {
      setConfirmOpen(true);
      return;
    }
    await executeSubmit(e.currentTarget);
  }

  return (
    <>
      <form ref={formRef} className="campus-form" onSubmit={submit}>
        {children}
        {admin && (
          <label>
            {en ? "Reason for this action" : "سبب الإجراء"}
            <input name="reason" required maxLength={500} />
          </label>
        )}
        <button className="campus-btn" disabled={busy}>
          {busy ? (en ? "Saving…" : "جارٍ الحفظ…") : label}
        </button>
        {message && (
          <p role="status" className="campus-result" dir="auto">
            {message}
          </p>
        )}
        {error && (
          <p role="alert" className="campus-error" dir="auto">
            {localize(error, en)}
          </p>
        )}
      </form>
      {confirmation && (
        <ConfirmDialog
          open={confirmOpen}
          en={en}
          title={en ? "Confirm action" : "تأكيد الإجراء"}
          message={confirmation}
          confirmLabel={label}
          busy={busy}
          onConfirm={() => {
            setConfirmOpen(false);
            if (formRef.current) {
              void executeSubmit(formRef.current);
            }
          }}
          onCancel={() => setConfirmOpen(false)}
        />
      )}
    </>
  );
}

export function Copy({ value, label }: { value: string; label: string }) {
  const [feedback, setFeedback] = useState("");
  return (
    <button
      className="campus-link"
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setFeedback("✓");
        } catch {
          setFeedback(value);
        }
      }}
    >
      {label} <span role="status">{feedback}</span>
    </button>
  );
}
