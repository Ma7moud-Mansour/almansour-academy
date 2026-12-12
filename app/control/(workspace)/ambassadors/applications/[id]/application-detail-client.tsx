"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ConfirmDialog from "@/app/confirm-dialog";
import {
  CLASSIFICATION_LABELS,
  MINDSET_QUESTIONS,
  STATUS_LABELS,
  labelForAcademicYear,
  labelForAvailability,
  labelForChannel,
  labelForReach,
  type ApplicationStatus,
} from "@/app/recruitment/constants";
import { allowedNextStatuses } from "@/app/recruitment/lifecycle";
import { SCORE_LIMITS } from "@/app/recruitment/scoring";

type DetailPayload = {
  application: {
    id: number;
    referenceCode: string;
    studentId: number | null;
    fullName: string;
    email: string;
    whatsapp: string;
    universityName: string;
    isOtherUniversity: boolean;
    faculty: string;
    department: string | null;
    academicYear: string;
    governorate: string | null;
    isGroupAdmin: boolean;
    groupName: string | null;
    groupPlatform: string | null;
    groupMemberCount: number | null;
    inStudentActivity: boolean;
    activityName: string | null;
    activityRole: string | null;
    estimatedReach: string;
    marketingChannels: string[];
    hasExperience: boolean;
    experienceSummary: string | null;
    socialLinks: string[];
    weeklyAvailability: string;
    locale: "ar" | "en";
    status: ApplicationStatus;
    interviewScheduledAt: string | null;
    interviewNotes: string | null;
    infoRequestMessage: string | null;
    provisionedAt: string | null;
    submittedAt: string;
    updatedAt: string;
    linkedStudent: {
      id: number;
      fullName: string;
      email: string;
      verified: boolean;
    } | null;
    provisionedProfile: {
      studentId: number;
      promoCode: string;
      ambassadorUid: string | null;
      status: string;
      customRateBps: number | null;
      discountBps: number | null;
      levelId: number | null;
    } | null;
  };
  answers: { questionKey: string; answerText: string }[];
  evaluation: {
    provisionalReachScore: number;
    provisionalAvailabilityScore: number;
    provisionalExperienceScore: number;
    reachScore: number;
    marketingScore: number | null;
    availabilityScore: number;
    motivationScore: number | null;
    experienceScore: number;
    totalScore: number;
    manualReviewCompleted: boolean;
    classification: string;
    reviewerName: string | null;
    reviewedAt: string | null;
  } | null;
  notes: {
    id: number;
    note: string;
    adminName: string;
    adminRole: string;
    createdAt: string;
  }[];
  history: {
    id: number;
    previousStatus: ApplicationStatus | null;
    newStatus: ApplicationStatus;
    reason: string | null;
    adminName: string;
    createdAt: string;
  }[];
  notifications: {
    id: number;
    channel: string;
    template: string;
    subject: string;
    bodyPreview: string;
    status: string;
    errorMessage: string | null;
    adminName: string;
    createdAt: string;
  }[];
  invitation: {
    id: number;
    email: string;
    ambassadorUid: string;
    promoCode: string;
    expiresAt: string;
    activatedAt: string | null;
  } | null;
  levels: {
    id: number;
    slug: string;
    nameAr: string;
    nameEn: string;
    defaultCommissionBps: number | null;
    defaultDiscountBps: number | null;
  }[];
  courses: { id: number; title: string; published: boolean }[];
};

export default function ApplicationDetailClient({
  detail,
  isSuperAdmin,
}: {
  detail: DetailPayload;
  isSuperAdmin: boolean;
}) {
  const router = useRouter();
  const app = detail.application;
  const nextStatuses = allowedNextStatuses(app.status);
  const nonAcceptStatuses = nextStatuses.filter((s) => s !== "ACCEPTED");
  const canAccept =
    nextStatuses.includes("ACCEPTED") ||
    (app.status === "ACCEPTED" && !app.provisionedAt);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  // Evaluation form state
  const [evalForm, setEvalForm] = useState({
    reachScore: String(detail.evaluation?.reachScore ?? 0),
    marketingScore:
      detail.evaluation?.marketingScore != null
        ? String(detail.evaluation.marketingScore)
        : "",
    availabilityScore: String(detail.evaluation?.availabilityScore ?? 0),
    motivationScore:
      detail.evaluation?.motivationScore != null
        ? String(detail.evaluation.motivationScore)
        : "",
    experienceScore: String(detail.evaluation?.experienceScore ?? 0),
  });

  // Status transition form state
  const [targetStatus, setTargetStatus] = useState<string>(
    nonAcceptStatuses[0] ?? "",
  );
  const [statusReason, setStatusReason] = useState("");
  const [infoRequestMessage, setInfoRequestMessage] = useState("");
  const [interviewScheduledAt, setInterviewScheduledAt] = useState("");
  const [interviewNotes, setInterviewNotes] = useState("");
  const [confirmStatusOpen, setConfirmStatusOpen] = useState(false);

  // Acceptance & provisioning form state
  const [provisionForm, setProvisionForm] = useState({
    promoCode: "",
    commissionRatePercent: "",
    discountPercent: "",
    levelId: detail.levels[0]?.id ? String(detail.levels[0].id) : "",
    eligibleCourseIds: [] as number[],
    reason: "",
  });
  const [confirmAcceptOpen, setConfirmAcceptOpen] = useState(false);
  const [createdActivationUrl, setCreatedActivationUrl] = useState<string | null>(
    null,
  );
  const [copiedActivation, setCopiedActivation] = useState(false);

  // Internal note state
  const [noteText, setNoteText] = useState("");

  // Direct notification state
  const [notifySubject, setNotifySubject] = useState("");
  const [notifyMessage, setNotifyMessage] = useState("");

  const answerMap = new Map(
    detail.answers.map((a) => [a.questionKey, a.answerText]),
  );

  const statusMeta = STATUS_LABELS[app.status];
  const classMeta =
    CLASSIFICATION_LABELS[detail.evaluation?.classification ?? "PENDING_REVIEW"] ??
    CLASSIFICATION_LABELS.PENDING_REVIEW;

  async function saveEvaluation(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const res = await fetch(
        `/api/admin/recruitment/applications/${app.id}/evaluation`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reachScore: Number(evalForm.reachScore),
            marketingScore:
              evalForm.marketingScore === ""
                ? null
                : Number(evalForm.marketingScore),
            availabilityScore: Number(evalForm.availabilityScore),
            motivationScore:
              evalForm.motivationScore === ""
                ? null
                : Number(evalForm.motivationScore),
            experienceScore: Number(evalForm.experienceScore),
          }),
        },
      );
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || "تعذر حفظ التقييم.");
        return;
      }
      setFeedback("تم حفظ درجات التقييم وتحديث التصنيف بنجاح.");
      router.refresh();
    } catch {
      setError("حدث خطأ أثناء حفظ التقييم.");
    } finally {
      setBusy(false);
    }
  }

  async function executeStatusTransition() {
    setConfirmStatusOpen(false);
    if (!targetStatus) return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const res = await fetch(
        `/api/admin/recruitment/applications/${app.id}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: targetStatus,
            reason: statusReason,
            infoRequestMessage:
              targetStatus === "ADDITIONAL_INFORMATION_REQUIRED"
                ? infoRequestMessage
                : undefined,
            interviewScheduledAt:
              targetStatus === "INTERVIEW_REQUIRED" && interviewScheduledAt
                ? new Date(interviewScheduledAt).toISOString()
                : undefined,
            interviewNotes:
              targetStatus === "INTERVIEW_REQUIRED" ? interviewNotes : undefined,
          }),
        },
      );
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || "تعذر تحديث حالة الطلب.");
        return;
      }
      setStatusReason("");
      setInfoRequestMessage("");
      setFeedback(
        json.warning
          ? `تم تحديث الحالة. ملاحظة: ${json.warning}`
          : "تم تحديث حالة الطلب وتسجيله في سجل التدقيق.",
      );
      router.refresh();
    } catch {
      setError("حدث خطأ أثناء تحديث الحالة.");
    } finally {
      setBusy(false);
    }
  }

  async function executeAcceptProvision() {
    setConfirmAcceptOpen(false);
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const res = await fetch(
        `/api/admin/recruitment/applications/${app.id}/accept`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            promoCode: provisionForm.promoCode || null,
            commissionRatePercent: provisionForm.commissionRatePercent || null,
            discountPercent: provisionForm.discountPercent || null,
            levelId: provisionForm.levelId ? Number(provisionForm.levelId) : null,
            eligibleCourseIds: provisionForm.eligibleCourseIds,
            reason: provisionForm.reason,
          }),
        },
      );
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || "تعذر قبول المتقدم وتهيئة حساب السفير.");
        return;
      }
      if (json.result?.activationUrl) {
        setCreatedActivationUrl(json.result.activationUrl);
      }
      setFeedback(
        json.result?.alreadyProvisioned
          ? "تم قبول هذا الطلب وتهيئة حساب السفير مسبقًا (عملية آمنة بدون تكرار)."
          : `تم قبول المتقدم وتجهيز كود الترويج (${json.result?.promoCode}) بنجاح.${json.warning ? " " + json.warning : ""}`,
      );
      router.refresh();
    } catch {
      setError("حدث خطأ أثناء تفعيل حساب السفير.");
    } finally {
      setBusy(false);
    }
  }

  async function submitNote(event: FormEvent) {
    event.preventDefault();
    if (!noteText.trim()) return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const res = await fetch(
        `/api/admin/recruitment/applications/${app.id}/notes`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ note: noteText }),
        },
      );
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || "تعذر حفظ الملاحظة.");
        return;
      }
      setNoteText("");
      setFeedback("تمت إضافة الملاحظة الداخلية.");
      router.refresh();
    } catch {
      setError("حدث خطأ أثناء إضافة الملاحظة.");
    } finally {
      setBusy(false);
    }
  }

  async function submitNotification(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const res = await fetch(
        `/api/admin/recruitment/applications/${app.id}/notify`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subject: notifySubject,
            message: notifyMessage,
          }),
        },
      );
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || "تعذر إرسال الإشعار.");
        return;
      }
      setNotifySubject("");
      setNotifyMessage("");
      setFeedback(
        json.deliveryStatus === "sent"
          ? "تم إرسال الإشعار بالبريد الإلكتروني وتسجيله بنجاح."
          : `تم تسجيل الإشعار (حالة البريد: ${json.deliveryStatus}${json.errorMessage ? " — " + json.errorMessage : ""}).`,
      );
      router.refresh();
    } catch {
      setError("حدث خطأ أثناء إرسال الإشعار.");
    } finally {
      setBusy(false);
    }
  }

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleString("ar-EG", {
      timeZone: "Africa/Cairo",
      dateStyle: "medium",
      timeStyle: "short",
    });

  return (
    <div className="recruit-admin">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <Link
            href="/control/ambassadors/applications"
            className="recruit-btn-subtle"
          >
            ← العودة إلى جدول الطلبات
          </Link>
          <h1 style={{ margin: "6px 0 4px" }}>{app.fullName}</h1>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
            <code dir="ltr" style={{ fontWeight: 800 }}>
              {app.referenceCode}
            </code>
            <span className={`recruit-badge tone-${statusMeta.tone}`}>
              {statusMeta.ar}
            </span>
            <span className={`recruit-badge tone-${classMeta.tone}`}>
              {detail.evaluation?.totalScore ?? 0}/100 · {classMeta.ar}
            </span>
          </div>
        </div>
      </div>

      {feedback && (
        <div className="recruit-alert is-success" role="status">
          {feedback}
        </div>
      )}
      {error && (
        <div className="recruit-alert is-error" role="alert">
          {error}
        </div>
      )}

      {createdActivationUrl && (
        <div className="recruit-alert is-info">
          <strong>
            رابط تفعيل حساب السفير (يُعرض مرة واحدة — أرسله للمتقدم إذا لم يكن البريد مفعّلًا):
          </strong>
          <div
            dir="ltr"
            style={{
              background: "#fff",
              border: "1px solid #d5c1a3",
              padding: "8px 10px",
              borderRadius: 8,
              margin: "8px 0",
              wordBreak: "break-all",
              fontSize: 13,
            }}
          >
            {createdActivationUrl}
          </div>
          <button
            type="button"
            className="recruit-btn-outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(createdActivationUrl);
                setCopiedActivation(true);
              } catch {}
            }}
          >
            {copiedActivation ? "تم النسخ ✓" : "نسخ رابط التفعيل"}
          </button>
        </div>
      )}

      <div className="recruit-admin-split">
        {/* LEFT COLUMN: Applicant Data + Written Answers + Timeline */}
        <div style={{ display: "grid", gap: 18 }}>
          <section className="recruit-admin-panel">
            <h2>البيانات الشخصية والتواصل والجامعة</h2>
            <dl className="recruit-review-dl">
              <div>
                <dt>الاسم بالكامل</dt>
                <dd>{app.fullName}</dd>
              </div>
              <div>
                <dt>البريد الإلكتروني</dt>
                <dd dir="ltr">{app.email}</dd>
              </div>
              <div>
                <dt>رقم الواتساب</dt>
                <dd dir="ltr">{app.whatsapp}</dd>
              </div>
              <div>
                <dt>حساب طالب موثّق مرتبط</dt>
                <dd>
                  {app.linkedStudent
                    ? `نعم (#${app.linkedStudent.id} · ${app.linkedStudent.email})`
                    : "لا يوجد حساب طالب مطابق حاليًا (سيُصدر رابط تفعيل عند القبول)"}
                </dd>
              </div>
              <div>
                <dt>الجامعة / المعهد</dt>
                <dd>
                  {app.universityName}
                  {app.isOtherUniversity ? " (أخرى)" : ""}
                </dd>
              </div>
              <div>
                <dt>الكلية</dt>
                <dd>{app.faculty}</dd>
              </div>
              <div>
                <dt>القسم</dt>
                <dd>{app.department || "—"}</dd>
              </div>
              <div>
                <dt>السنة الدراسية</dt>
                <dd>{labelForAcademicYear(app.academicYear, "ar")}</dd>
              </div>
              <div>
                <dt>المحافظة</dt>
                <dd>{app.governorate || "—"}</dd>
              </div>
              <div>
                <dt>تاريخ التقديم</dt>
                <dd>{formatDate(app.submittedAt)}</dd>
              </div>
            </dl>
          </section>

          <section className="recruit-admin-panel">
            <h2>المجتمع والوصول التسويقي (بيانات ذاتية غير موثّقة)</h2>
            <dl className="recruit-review-dl">
              <div>
                <dt>أدمن/مشرف جروب طلابي</dt>
                <dd>
                  {app.isGroupAdmin
                    ? `${app.groupName} (${app.groupPlatform} · ~${app.groupMemberCount} عضو)`
                    : "لا"}
                </dd>
              </div>
              <div>
                <dt>نشاط طلابي / أسرة</dt>
                <dd>
                  {app.inStudentActivity
                    ? `${app.activityName} — ${app.activityRole}`
                    : "لا"}
                </dd>
              </div>
              <div>
                <dt>الوصول الشخصي التقريبي</dt>
                <dd>{labelForReach(app.estimatedReach, "ar")}</dd>
              </div>
              <div>
                <dt>التفرغ الأسبوعي</dt>
                <dd>{labelForAvailability(app.weeklyAvailability, "ar")}</dd>
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <dt>قنوات التسويق</dt>
                <dd>
                  {app.marketingChannels
                    .map((c) => labelForChannel(c, "ar"))
                    .join(" · ")}
                </dd>
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <dt>خبرة تسويقية سابقة</dt>
                <dd>
                  {app.hasExperience
                    ? app.experienceSummary || "نعم (دون تفاصيل إضافية)"
                    : "لا"}
                </dd>
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <dt>روابط التواصل والمجتمعات العامة</dt>
                <dd>
                  {app.socialLinks.length ? (
                    <ul style={{ margin: "4px 0 0", paddingInlineStart: 18 }}>
                      {app.socialLinks.map((url) => (
                        <li key={url}>
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            dir="ltr"
                          >
                            {url}
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
            </dl>
          </section>

          <section className="recruit-admin-panel">
            <h2>الإجابات الكتابية (العقلية التسويقية)</h2>
            <div style={{ display: "grid", gap: 14 }}>
              {MINDSET_QUESTIONS.map((q) => (
                <div key={q.key} className="recruit-review-block" style={{ margin: 0 }}>
                  <strong style={{ display: "block", marginBottom: 6, fontSize: 14.5 }}>
                    {q.ar}
                  </strong>
                  <p
                    style={{
                      margin: 0,
                      whiteSpace: "pre-wrap",
                      color: "var(--ink-muted)",
                      fontSize: 14.5,
                    }}
                  >
                    {answerMap.get(q.key) || "—"}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Internal Admin Notes */}
          <section className="recruit-admin-panel">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 12,
              }}
            >
              <h2 style={{ margin: 0 }}>ملاحظات الإدارة الداخلية</h2>
              <span className="recruit-badge tone-warn">
                داخلي فقط · لا يظهر للمتقدم أبدًا
              </span>
            </div>
            <form onSubmit={submitNote} style={{ display: "grid", gap: 10, marginBottom: 16 }}>
              <textarea
                className="recruit-textarea"
                maxLength={2000}
                value={noteText}
                placeholder="أضف ملاحظة داخلية لفريق المراجعة..."
                onChange={(e) => setNoteText(e.target.value)}
              />
              <div>
                <button type="submit" className="recruit-btn" disabled={busy}>
                  إضافة ملاحظة داخلية
                </button>
              </div>
            </form>
            {detail.notes.length ? (
              <ul className="recruit-timeline">
                {detail.notes.map((n) => (
                  <li key={n.id} style={{ display: "block" }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: 6,
                        fontSize: 12.5,
                        color: "var(--ink-soft)",
                      }}
                    >
                      <strong>{n.adminName}</strong>
                      <span>{formatDate(n.createdAt)}</span>
                    </div>
                    <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{n.note}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p style={{ color: "var(--ink-soft)", fontSize: 14 }}>
                لا توجد ملاحظات داخلية بعد.
              </p>
            )}
          </section>

          {/* Activity Timeline & Notifications */}
          <section className="recruit-admin-panel">
            <h2>سجل حالات الطلب والنشاط</h2>
            <ul className="recruit-timeline">
              {detail.history.map((h) => (
                <li key={h.id} style={{ display: "block" }}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: 8,
                    }}
                  >
                    <div>
                      {h.previousStatus && (
                        <span>{STATUS_LABELS[h.previousStatus].ar} ← </span>
                      )}
                      <span
                        className={`recruit-badge tone-${STATUS_LABELS[h.newStatus].tone}`}
                      >
                        {STATUS_LABELS[h.newStatus].ar}
                      </span>
                    </div>
                    <small style={{ color: "var(--ink-soft)" }}>
                      {h.adminName} · {formatDate(h.createdAt)}
                    </small>
                  </div>
                  {h.reason && (
                    <p style={{ margin: "6px 0 0", fontSize: 13.5, color: "var(--ink-muted)" }}>
                      السبب: {h.reason}
                    </p>
                  )}
                </li>
              ))}
            </ul>

            {detail.notifications.length > 0 && (
              <div style={{ marginTop: 20 }}>
                <h3>سجل الإشعارات المرسلة</h3>
                <ul className="recruit-timeline">
                  {detail.notifications.map((n) => (
                    <li key={n.id} style={{ display: "block" }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: 8,
                          flexWrap: "wrap",
                        }}
                      >
                        <strong>{n.subject}</strong>
                        <span
                          className={`recruit-badge ${n.status === "sent" ? "tone-success" : n.status === "failed" ? "tone-danger" : "tone-neutral"}`}
                        >
                          {n.channel} · {n.status}
                        </span>
                      </div>
                      <small style={{ color: "var(--ink-soft)" }}>
                        {n.adminName} · {formatDate(n.createdAt)}
                        {n.errorMessage ? ` · ${n.errorMessage}` : ""}
                      </small>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN: Evaluation + Status Transitions + Provisioning + Notify */}
        <div style={{ display: "grid", gap: 18 }}>
          {/* 100-Point Evaluation Rubric */}
          <section className="recruit-admin-panel">
            <h2>نظام التقييم (100 درجة)</h2>
            <p style={{ fontSize: 13.5, color: "var(--ink-muted)", margin: "0 0 14px" }}>
              الدرجات المبدئية للوصول والتفرغ والخبرة محسوبة من بيانات ذاتية غير موثّقة. يتم تقييم العقلية التسويقية والدافع يدويًا فقط، ولا يتم القبول أو الرفض تلقائيًا أبدًا.
            </p>
            <form onSubmit={saveEvaluation} style={{ display: "grid", gap: 12 }}>
              <div className="recruit-field">
                <label className="recruit-label" htmlFor="ev-reach">
                  <span>الوصول والعلاقات الجامعية (0–{SCORE_LIMITS.reach})</span>
                  <span className="recruit-opt">
                    مبدئي: {detail.evaluation?.provisionalReachScore ?? 0}
                  </span>
                </label>
                <input
                  id="ev-reach"
                  type="number"
                  min={0}
                  max={SCORE_LIMITS.reach}
                  className="recruit-input"
                  value={evalForm.reachScore}
                  onChange={(e) =>
                    setEvalForm((p) => ({ ...p, reachScore: e.target.value }))
                  }
                />
              </div>

              <div className="recruit-field">
                <label className="recruit-label" htmlFor="ev-mkt">
                  <span>العقلية التسويقية والتواصل (0–{SCORE_LIMITS.marketing})</span>
                  <span className="recruit-opt">تقييم يدوي</span>
                </label>
                <input
                  id="ev-mkt"
                  type="number"
                  min={0}
                  max={SCORE_LIMITS.marketing}
                  className="recruit-input"
                  placeholder="أدخل التقييم اليدوي"
                  value={evalForm.marketingScore}
                  onChange={(e) =>
                    setEvalForm((p) => ({ ...p, marketingScore: e.target.value }))
                  }
                />
              </div>

              <div className="recruit-field">
                <label className="recruit-label" htmlFor="ev-avail">
                  <span>الالتزام والتفرغ (0–{SCORE_LIMITS.availability})</span>
                  <span className="recruit-opt">
                    مبدئي: {detail.evaluation?.provisionalAvailabilityScore ?? 0}
                  </span>
                </label>
                <input
                  id="ev-avail"
                  type="number"
                  min={0}
                  max={SCORE_LIMITS.availability}
                  className="recruit-input"
                  value={evalForm.availabilityScore}
                  onChange={(e) =>
                    setEvalForm((p) => ({
                      ...p,
                      availabilityScore: e.target.value,
                    }))
                  }
                />
              </div>

              <div className="recruit-field">
                <label className="recruit-label" htmlFor="ev-mot">
                  <span>الدافع والشغف (0–{SCORE_LIMITS.motivation})</span>
                  <span className="recruit-opt">تقييم يدوي</span>
                </label>
                <input
                  id="ev-mot"
                  type="number"
                  min={0}
                  max={SCORE_LIMITS.motivation}
                  className="recruit-input"
                  placeholder="أدخل التقييم اليدوي"
                  value={evalForm.motivationScore}
                  onChange={(e) =>
                    setEvalForm((p) => ({ ...p, motivationScore: e.target.value }))
                  }
                />
              </div>

              <div className="recruit-field">
                <label className="recruit-label" htmlFor="ev-exp">
                  <span>الخبرة السابقة (0–{SCORE_LIMITS.experience})</span>
                  <span className="recruit-opt">
                    مبدئي: {detail.evaluation?.provisionalExperienceScore ?? 0}
                  </span>
                </label>
                <input
                  id="ev-exp"
                  type="number"
                  min={0}
                  max={SCORE_LIMITS.experience}
                  className="recruit-input"
                  value={evalForm.experienceScore}
                  onChange={(e) =>
                    setEvalForm((p) => ({
                      ...p,
                      experienceScore: e.target.value,
                    }))
                  }
                />
              </div>

              <button type="submit" className="recruit-btn" disabled={busy}>
                حفظ التقييم
              </button>
            </form>
          </section>

          {/* Status Transitions */}
          {nonAcceptStatuses.length > 0 && (
            <section className="recruit-admin-panel">
              <h2>تحديث حالة الطلب</h2>
              <div style={{ display: "grid", gap: 12 }}>
                <div className="recruit-field">
                  <label className="recruit-label" htmlFor="st-next">
                    الحالة التالية المسموحة
                  </label>
                  <select
                    id="st-next"
                    className="recruit-select"
                    value={targetStatus}
                    onChange={(e) => setTargetStatus(e.target.value)}
                  >
                    {nonAcceptStatuses.map((st) => (
                      <option key={st} value={st}>
                        {STATUS_LABELS[st].ar} ({st})
                      </option>
                    ))}
                  </select>
                </div>

                {targetStatus === "ADDITIONAL_INFORMATION_REQUIRED" && (
                  <div className="recruit-field">
                    <label className="recruit-label" htmlFor="st-info">
                      المعلومات الإضافية المطلوبة من المتقدم *
                    </label>
                    <textarea
                      id="st-info"
                      className="recruit-textarea"
                      value={infoRequestMessage}
                      onChange={(e) => setInfoRequestMessage(e.target.value)}
                    />
                  </div>
                )}

                {targetStatus === "INTERVIEW_REQUIRED" && (
                  <>
                    <div className="recruit-field">
                      <label className="recruit-label" htmlFor="st-int-date">
                        موعد المقابلة (اختياري)
                      </label>
                      <input
                        id="st-int-date"
                        type="datetime-local"
                        className="recruit-input"
                        value={interviewScheduledAt}
                        onChange={(e) => setInterviewScheduledAt(e.target.value)}
                      />
                    </div>
                    <div className="recruit-field">
                      <label className="recruit-label" htmlFor="st-int-notes">
                        ملاحظات المقابلة (رابط أو تعليمات)
                      </label>
                      <textarea
                        id="st-int-notes"
                        className="recruit-textarea"
                        value={interviewNotes}
                        onChange={(e) => setInterviewNotes(e.target.value)}
                      />
                    </div>
                  </>
                )}

                <div className="recruit-field">
                  <label className="recruit-label" htmlFor="st-reason">
                    السبب (يُسجل في سجل التدقيق)
                  </label>
                  <input
                    id="st-reason"
                    className="recruit-input"
                    value={statusReason}
                    onChange={(e) => setStatusReason(e.target.value)}
                  />
                </div>

                <button
                  type="button"
                  className="recruit-btn-outline"
                  disabled={busy}
                  onClick={() => {
                    if (
                      ["REJECTED", "ARCHIVED", "WITHDRAWN"].includes(targetStatus)
                    ) {
                      setConfirmStatusOpen(true);
                    } else {
                      void executeStatusTransition();
                    }
                  }}
                >
                  تنفيذ تحديث الحالة
                </button>
              </div>
            </section>
          )}

          {/* Acceptance & Ambassador Account Provisioning (Super Admin) */}
          <section className="recruit-admin-panel">
            <h2>القبول وتهيئة حساب السفير</h2>
            {app.provisionedProfile ? (
              <div className="recruit-alert is-success">
                <strong>تم القبول وتفعيل ملف السفير بالفعل</strong>
                <p style={{ margin: "6px 0 0" }}>
                  معرّف السفير: <code dir="ltr">{app.provisionedProfile.ambassadorUid ?? "—"}</code>
                  <br />
                  كود الترويج: <code dir="ltr">{app.provisionedProfile.promoCode}</code>
                </p>
              </div>
            ) : detail.invitation ? (
              <div className="recruit-alert is-info">
                <strong>تم القبول وإصدار دعوة تفعيل الحساب</strong>
                <p style={{ margin: "6px 0 0" }}>
                  معرّف السفير: <code dir="ltr">{detail.invitation.ambassadorUid}</code>
                  <br />
                  كود الترويج المحجوز: <code dir="ltr">{detail.invitation.promoCode}</code>
                  <br />
                  الحالة:{" "}
                  {detail.invitation.activatedAt
                    ? "تم تفعيل الحساب"
                    : "بانتظار إكمال المتقدم لتفعيل الحساب"}
                </p>
              </div>
            ) : !canAccept ? (
              <p style={{ color: "var(--ink-muted)", fontSize: 14 }}>
                انقل الطلب إلى «قيد المراجعة» أو «القائمة المختصرة» أو «مطلوب مقابلة» أولًا لتفعيل إجراء القبول.
              </p>
            ) : !isSuperAdmin ? (
              <div className="recruit-alert is-info">
                قبول المتقدم وتكوين نسب العمولات والأكواد يتطلب صلاحية مدير المنصة (Super Admin).
              </div>
            ) : (
              <div style={{ display: "grid", gap: 12 }}>
                <p style={{ fontSize: 13.5, color: "var(--ink-muted)", margin: 0 }}>
                  {app.linkedStudent
                    ? "سيتم ربط صلاحية السفير مباشرة بحساب الطالب الموثّق الموجود وتوليد كود الترويج."
                    : "لا يوجد حساب موثّق مطابق لهذا البريد — سيتم إنشاء رابط تفعيل آمن لمرة واحدة."}
                </p>

                <div className="recruit-field">
                  <label className="recruit-label" htmlFor="pr-code">
                    كود ترويجي مخصص (اتركه فارغًا للتوليد التلقائي)
                  </label>
                  <input
                    id="pr-code"
                    dir="ltr"
                    className="recruit-input"
                    placeholder="مثال: AHMED2026"
                    value={provisionForm.promoCode}
                    onChange={(e) =>
                      setProvisionForm((p) => ({ ...p, promoCode: e.target.value }))
                    }
                  />
                </div>

                <div className="recruit-field">
                  <label className="recruit-label" htmlFor="pr-level">
                    مستوى السفير
                  </label>
                  <select
                    id="pr-level"
                    className="recruit-select"
                    value={provisionForm.levelId}
                    onChange={(e) =>
                      setProvisionForm((p) => ({ ...p, levelId: e.target.value }))
                    }
                  >
                    {detail.levels.map((lvl) => (
                      <option key={lvl.id} value={lvl.id}>
                        {lvl.nameAr} ({lvl.nameEn})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="recruit-field-grid">
                  <div className="recruit-field">
                    <label className="recruit-label" htmlFor="pr-rate">
                      عمولة مخصصة % (اختياري)
                    </label>
                    <input
                      id="pr-rate"
                      type="number"
                      step="0.01"
                      min={0}
                      max={100}
                      className="recruit-input"
                      value={provisionForm.commissionRatePercent}
                      onChange={(e) =>
                        setProvisionForm((p) => ({
                          ...p,
                          commissionRatePercent: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div className="recruit-field">
                    <label className="recruit-label" htmlFor="pr-disc">
                      خصم الكود % (اختياري)
                    </label>
                    <input
                      id="pr-disc"
                      type="number"
                      step="0.01"
                      min={0}
                      max={100}
                      className="recruit-input"
                      value={provisionForm.discountPercent}
                      onChange={(e) =>
                        setProvisionForm((p) => ({
                          ...p,
                          discountPercent: e.target.value,
                        }))
                      }
                    />
                  </div>
                </div>

                {detail.courses.length > 0 && (
                  <div className="recruit-field">
                    <span className="recruit-label">
                      الكورسات المؤهلة (اتركها غير محددة لكل الكورسات)
                    </span>
                    <div
                      style={{
                        maxHeight: 150,
                        overflowY: "auto",
                        border: "1px solid #dbe2e8",
                        borderRadius: 10,
                        padding: 8,
                        display: "grid",
                        gap: 6,
                      }}
                    >
                      {detail.courses.map((course) => {
                        const checked = provisionForm.eligibleCourseIds.includes(
                          course.id,
                        );
                        return (
                          <label
                            key={course.id}
                            style={{ display: "flex", gap: 8, fontSize: 13.5 }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setProvisionForm((p) => ({
                                  ...p,
                                  eligibleCourseIds: checked
                                    ? p.eligibleCourseIds.filter(
                                        (id) => id !== course.id,
                                      )
                                    : [...p.eligibleCourseIds, course.id],
                                }))
                              }
                            />
                            <span>{course.title}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="recruit-field">
                  <label className="recruit-label" htmlFor="pr-reason">
                    ملاحظة / سبب القبول
                  </label>
                  <input
                    id="pr-reason"
                    className="recruit-input"
                    value={provisionForm.reason}
                    onChange={(e) =>
                      setProvisionForm((p) => ({ ...p, reason: e.target.value }))
                    }
                  />
                </div>

                <button
                  type="button"
                  className="recruit-btn"
                  disabled={busy}
                  onClick={() => setConfirmAcceptOpen(true)}
                >
                  قبول المتقدم وتهيئة حساب السفير
                </button>
              </div>
            )}
          </section>

          {/* Send Notification */}
          <section className="recruit-admin-panel">
            <h2>إرسال إشعار للمتقدم</h2>
            <form onSubmit={submitNotification} style={{ display: "grid", gap: 10 }}>
              <div className="recruit-field">
                <label className="recruit-label" htmlFor="nt-subj">
                  عنوان الرسالة
                </label>
                <input
                  id="nt-subj"
                  required
                  className="recruit-input"
                  value={notifySubject}
                  onChange={(e) => setNotifySubject(e.target.value)}
                />
              </div>
              <div className="recruit-field">
                <label className="recruit-label" htmlFor="nt-msg">
                  نص الإشعار
                </label>
                <textarea
                  id="nt-msg"
                  required
                  className="recruit-textarea"
                  value={notifyMessage}
                  onChange={(e) => setNotifyMessage(e.target.value)}
                />
              </div>
              <button type="submit" className="recruit-btn-outline" disabled={busy}>
                إرسال الإشعار
              </button>
            </form>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={confirmStatusOpen}
        title="تأكيد تغيير حالة الطلب"
        message={`هل أنت متأكد من تغيير حالة طلب ${app.fullName} إلى «${STATUS_LABELS[targetStatus as ApplicationStatus]?.ar ?? targetStatus}»؟`}
        confirmLabel="تأكيد التنفيذ"
        busy={busy}
        onConfirm={executeStatusTransition}
        onCancel={() => setConfirmStatusOpen(false)}
      />

      <ConfirmDialog
        open={confirmAcceptOpen}
        title="تأكيد قبول المتقدم وتهيئة الحساب"
        message={`سيتم قبول ${app.fullName} كسفير جامعي وتوليد كود الترويج وتهيئة ملف السفير أو رابط التفعيل وإرسال إشعار القبول. هل تريد المتابعة؟`}
        confirmLabel="نعم، قبول وتهيئة الحساب"
        busy={busy}
        onConfirm={executeAcceptProvision}
        onCancel={() => setConfirmAcceptOpen(false)}
      />
    </div>
  );
}
