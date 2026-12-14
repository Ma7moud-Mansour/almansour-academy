"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ACADEMIC_YEARS,
  EGYPTIAN_GOVERNORATES,
  ESTIMATED_REACH_OPTIONS,
  GROUP_PLATFORMS,
  MARKETING_CHANNELS,
  MINDSET_QUESTIONS,
  REQUIRED_AGREEMENTS,
  STATUS_LABELS,
  UNIVERSITY_CATEGORIES,
  WEEKLY_AVAILABILITY_OPTIONS,
  labelForAcademicYear,
  labelForAvailability,
  labelForChannel,
  labelForReach,
  withLang,
  type AgreementKey,
  type MindsetQuestionKey,
  type RecruitmentLang,
} from "@/app/recruitment/constants";
import type { UniversityDirectoryItem } from "@/app/recruitment/service";

const DRAFT_STORAGE_KEY = "elmansour_ambassador_draft_v1";

type WizardFormState = {
  fullName: string;
  email: string;
  whatsapp: string;
  universityId: number | null;
  universityName: string;
  isOtherUniversity: boolean;
  faculty: string;
  facultyCustomMode: boolean;
  department: string;
  academicYear: string;
  governorate: string;
  isGroupAdmin: boolean;
  groupName: string;
  groupPlatform: string;
  groupMemberCount: string;
  inStudentActivity: boolean;
  activityName: string;
  activityRole: string;
  estimatedReach: string;
  marketingChannels: string[];
  hasExperience: boolean;
  experienceSummary: string;
  socialLinks: string[];
  weeklyAvailability: string;
  answers: Record<MindsetQuestionKey, string>;
  agreements: Record<AgreementKey, boolean>;
  website: string;
};

type SuccessState = {
  referenceCode: string;
  firstName: string;
  status: keyof typeof STATUS_LABELS;
  statusToken: string | null;
  emailDelivery: "sent" | "failed" | "skipped";
  responseTimeAr: string | null;
  responseTimeEn: string | null;
};

function initialAgreements(): Record<AgreementKey, boolean> {
  return {
    accurateInformation: false,
    noGuaranteedAcceptance: false,
    professionalRepresentation: false,
    noSpamOrMisleadingClaims: false,
    noUnauthorizedPricing: false,
    privacyProcessingConsent: false,
    commercialTermsCommunicated: false,
  };
}

function initialAnswers(): Record<MindsetQuestionKey, string> {
  return {
    why_ambassador: "",
    promote_programming_course: "",
    handle_price_objection: "",
    needed_subjects: "",
  };
}

function createInitialState(): WizardFormState {
  return {
    fullName: "",
    email: "",
    whatsapp: "",
    universityId: null,
    universityName: "",
    isOtherUniversity: false,
    faculty: "",
    facultyCustomMode: false,
    department: "",
    academicYear: "",
    governorate: "",
    isGroupAdmin: false,
    groupName: "",
    groupPlatform: "whatsapp",
    groupMemberCount: "",
    inStudentActivity: false,
    activityName: "",
    activityRole: "",
    estimatedReach: "",
    marketingChannels: [],
    hasExperience: false,
    experienceSummary: "",
    socialLinks: [""],
    weeklyAvailability: "",
    answers: initialAnswers(),
    agreements: initialAgreements(),
    website: "",
  };
}

export default function ApplicationWizard({
  lang,
  universities,
  applicationsOpen,
  basePath,
  academyOrigin,
}: {
  lang: RecruitmentLang;
  universities: UniversityDirectoryItem[];
  applicationsOpen: boolean;
  basePath: string;
  academyOrigin: string;
}) {
  const en = lang === "en";
  const t = (ar: string, enText: string) => (en ? enText : ar);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [maxVisitedStep, setMaxVisitedStep] = useState<number>(1);
  const [form, setForm] = useState<WizardFormState>(createInitialState);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  function validation(key: string, hint?: string) {
    const invalid = !!fieldErrors[key];
    return {
      "data-field": key,
      "aria-invalid": invalid || undefined,
      "aria-describedby":
        [hint, invalid ? "error-" + key : ""].filter(Boolean).join(" ") ||
        undefined,
    };
  }
  useEffect(() => {
    if (!formError) return;
    const field =
      document.querySelector<HTMLElement>("[data-field][aria-invalid=true]") ??
      document.getElementById("recruit-errors");
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center" });
  }, [formError, fieldErrors]);
  const [submitting, setSubmitting] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [success, setSuccess] = useState<SuccessState | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Searchable university combobox state
  const [uniSearch, setUniSearch] = useState("");
  const [uniDropdownOpen, setUniDropdownOpen] = useState(false);
  const comboRef = useRef<HTMLDivElement>(null);

  const startedAtRef = useRef<number>(0);
  const idempotencyKeyRef = useRef<string>("");

  useEffect(() => {
    startedAtRef.current = Date.now();
    idempotencyKeyRef.current = crypto.randomUUID();
    const restore = requestAnimationFrame(() => {
      // Recover ONLY non-sensitive form draft fields from sessionStorage (never email/whatsapp/name).
      try {
        const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as Partial<WizardFormState>;
          setForm((prev) => ({
            ...prev,
            universityId:
              typeof saved.universityId === "number"
                ? saved.universityId
                : null,
            universityName:
              typeof saved.universityName === "string"
                ? saved.universityName
                : "",
            isOtherUniversity: Boolean(saved.isOtherUniversity),
            faculty: typeof saved.faculty === "string" ? saved.faculty : "",
            facultyCustomMode: Boolean(saved.facultyCustomMode),
            department:
              typeof saved.department === "string" ? saved.department : "",
            academicYear:
              typeof saved.academicYear === "string" ? saved.academicYear : "",
            governorate:
              typeof saved.governorate === "string" ? saved.governorate : "",
            isGroupAdmin: Boolean(saved.isGroupAdmin),
            groupName:
              typeof saved.groupName === "string" ? saved.groupName : "",
            groupPlatform:
              typeof saved.groupPlatform === "string"
                ? saved.groupPlatform
                : "whatsapp",
            groupMemberCount:
              typeof saved.groupMemberCount === "string"
                ? saved.groupMemberCount
                : "",
            inStudentActivity: Boolean(saved.inStudentActivity),
            activityName:
              typeof saved.activityName === "string" ? saved.activityName : "",
            activityRole:
              typeof saved.activityRole === "string" ? saved.activityRole : "",
            estimatedReach:
              typeof saved.estimatedReach === "string"
                ? saved.estimatedReach
                : "",
            marketingChannels: Array.isArray(saved.marketingChannels)
              ? saved.marketingChannels
              : [],
            hasExperience: Boolean(saved.hasExperience),
            experienceSummary:
              typeof saved.experienceSummary === "string"
                ? saved.experienceSummary
                : "",
            socialLinks:
              Array.isArray(saved.socialLinks) && saved.socialLinks.length
                ? saved.socialLinks
                : [""],
            weeklyAvailability:
              typeof saved.weeklyAvailability === "string"
                ? saved.weeklyAvailability
                : "",
            answers: {
              ...initialAnswers(),
              ...(saved.answers ?? {}),
            },
            // Consent checkboxes are NEVER restored or preselected!
            agreements: initialAgreements(),
          }));
          if (
            typeof saved.universityName === "string" &&
            saved.universityName
          ) {
            setUniSearch(saved.universityName);
          }
          setDraftRestored(true);
        }
      } catch {
        // Ignore storage access errors in restricted private browsers.
      }
    });
    return () => cancelAnimationFrame(restore);
  }, []);

  // Persist non-sensitive draft fields only to sessionStorage.
  useEffect(() => {
    if (success) return;
    const hasContent =
      Boolean(form.universityName) ||
      Boolean(form.faculty) ||
      Boolean(form.estimatedReach) ||
      Boolean(form.answers.why_ambassador);
    if (!hasContent) return;
    try {
      const safeDraft = {
        universityId: form.universityId,
        universityName: form.universityName,
        isOtherUniversity: form.isOtherUniversity,
        faculty: form.faculty,
        facultyCustomMode: form.facultyCustomMode,
        department: form.department,
        academicYear: form.academicYear,
        governorate: form.governorate,
        isGroupAdmin: form.isGroupAdmin,
        groupName: form.groupName,
        groupPlatform: form.groupPlatform,
        groupMemberCount: form.groupMemberCount,
        inStudentActivity: form.inStudentActivity,
        activityName: form.activityName,
        activityRole: form.activityRole,
        estimatedReach: form.estimatedReach,
        marketingChannels: form.marketingChannels,
        hasExperience: form.hasExperience,
        experienceSummary: form.experienceSummary,
        socialLinks: form.socialLinks,
        weeklyAvailability: form.weeklyAvailability,
        answers: form.answers,
      };
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(safeDraft));
    } catch {
      // Ignore storage quota errors.
    }
  }, [form, success]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        comboRef.current &&
        !comboRef.current.contains(event.target as Node)
      ) {
        setUniDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const selectedUniversity = useMemo(
    () => universities.find((u) => u.id === form.universityId) ?? null,
    [universities, form.universityId],
  );

  const filteredUniversities = useMemo(() => {
    const q = uniSearch.trim().toLowerCase();
    if (!q) return universities;
    return universities.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        (u.nameEn && u.nameEn.toLowerCase().includes(q)) ||
        (u.governorate && u.governorate.toLowerCase().includes(q)),
    );
  }, [universities, uniSearch]);

  function clearDraft() {
    try {
      sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {}
    setForm(createInitialState());
    setUniSearch("");
    setFieldErrors({});
    setFormError("");
    setDraftRestored(false);
    setStep(1);
    setMaxVisitedStep(1);
  }

  function validateStep(targetStep: 1 | 2 | 3 | 4): Record<string, string> {
    const errors: Record<string, string> = {};

    if (targetStep === 1) {
      const name = form.fullName.trim();
      if (name.length < 4 || !name.includes(" ")) {
        errors.fullName = t(
          "يرجى كتابة الاسم بالكامل (الاسم الأول والأخير).",
          "Enter your full name (first and last name).",
        );
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) {
        errors.email = t(
          "يرجى إدخال بريد إلكتروني صحيح.",
          "Enter a valid email address.",
        );
      }
      const wa = form.whatsapp
        .trim()
        .replace(/[\s().-]/g, "")
        .replace(/^\+20/, "0")
        .replace(/^0020/, "0");
      if (!/^01[0125]\d{8}$/.test(wa) && !/^\+\d{10,15}$/.test(wa)) {
        errors.whatsapp = t(
          "يرجى إدخال رقم واتساب مصري أو دولي صحيح.",
          "Enter a valid Egyptian or international WhatsApp number.",
        );
      }
      if (form.universityName.trim().length < 2) {
        errors.universityName = t(
          "يرجى اختيار جامعتك أو كتابة اسمها.",
          "Select your university or enter its name.",
        );
      }
      if (form.faculty.trim().length < 2) {
        errors.faculty = t(
          "يرجى اختيار أو كتابة اسم الكلية.",
          "Select or enter your faculty.",
        );
      }
      if (!form.academicYear) {
        errors.academicYear = t(
          "يرجى اختيار السنة الدراسية.",
          "Select your academic year.",
        );
      }
    }

    if (targetStep === 2) {
      if (form.isGroupAdmin) {
        if (form.groupName.trim().length < 2) {
          errors.groupName = t(
            "يرجى كتابة اسم الجروب الطلابي.",
            "Enter the student group name.",
          );
        }
        if (!form.groupPlatform) {
          errors.groupPlatform = t(
            "يرجى اختيار المنصة.",
            "Select the platform.",
          );
        }
        const members = Number(form.groupMemberCount);
        if (
          !form.groupMemberCount ||
          !Number.isInteger(members) ||
          members < 1
        ) {
          errors.groupMemberCount = t(
            "يرجى إدخال العدد التقريبي للأعضاء.",
            "Enter the approximate member count.",
          );
        }
      }
      if (form.inStudentActivity) {
        if (form.activityName.trim().length < 2) {
          errors.activityName = t(
            "يرجى كتابة اسم النشاط الطلابي أو الأسرة.",
            "Enter the organization name.",
          );
        }
        if (form.activityRole.trim().length < 2) {
          errors.activityRole = t(
            "يرجى كتابة دورك الحالي.",
            "Enter your current role.",
          );
        }
      }
      if (!form.estimatedReach) {
        errors.estimatedReach = t(
          "يرجى اختيار مدى الوصول التقريبي.",
          "Select your estimated student reach.",
        );
      }
      if (form.marketingChannels.length === 0) {
        errors.marketingChannels = t(
          "يرجى اختيار قناة تسويق واحدة على الأقل.",
          "Select at least one marketing channel.",
        );
      }
      const nonEmptyLinks = form.socialLinks
        .map((s) => s.trim())
        .filter(Boolean);
      for (const link of nonEmptyLinks) {
        try {
          const parsed = new URL(link);
          if (!["http:", "https:"].includes(parsed.protocol)) {
            errors.socialLinks = t(
              "يجب أن تبدأ الروابط بـ https://",
              "Links must start with https://",
            );
          }
        } catch {
          errors.socialLinks = t(
            "يرجى التأكد من صحة الروابط العامة المدخلة (تبدأ بـ https://).",
            "Please enter valid public URLs starting with https://.",
          );
        }
      }
    }

    if (targetStep === 3) {
      for (const q of MINDSET_QUESTIONS) {
        const val = form.answers[q.key].trim();
        if (val.length < q.minLength) {
          errors[`answers.${q.key}`] = t(
            `يرجى كتابة إجابة واضحة لا تقل عن ${q.minLength} حرفًا.`,
            `Please write at least ${q.minLength} characters.`,
          );
        } else if (val.length > q.maxLength) {
          errors[`answers.${q.key}`] = t(
            `يرجى ألا تتجاوز الإجابة ${q.maxLength} حرفًا.`,
            `Please keep your answer under ${q.maxLength} characters.`,
          );
        }
      }
      if (!form.weeklyAvailability) {
        errors.weeklyAvailability = t(
          "يرجى اختيار الوقت المتاح أسبوعيًا.",
          "Select your weekly availability.",
        );
      }
    }

    if (targetStep === 4) {
      for (const item of REQUIRED_AGREEMENTS) {
        if (!form.agreements[item.key]) {
          errors[`agreements.${item.key}`] = t(
            "هذا الإقرار مطلوب لإرسال الطلب.",
            "This acknowledgment is required.",
          );
        }
      }
    }

    return errors;
  }

  function handleNext() {
    const errors = validateStep(step);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setFormError(
        t(
          "يرجى استكمال الحقول المطلوبة قبل الانتقال للخطوة التالية.",
          "Please complete the highlighted fields before continuing.",
        ),
      );
      return;
    }
    setFormError("");
    const nextStep = Math.min(4, step + 1) as 1 | 2 | 3 | 4;
    setStep(nextStep);
    setMaxVisitedStep((prev) => Math.max(prev, nextStep));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handlePrev() {
    setFormError("");
    setFieldErrors({});
    setStep((prev) => Math.max(1, prev - 1) as 1 | 2 | 3 | 4);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit() {
    const step4Errors = validateStep(4);
    setFieldErrors(step4Errors);
    if (Object.keys(step4Errors).length > 0) {
      setFormError(
        t(
          "يرجى الموافقة على جميع البنود المطلوبة قبل إرسال الطلب.",
          "Please accept all required acknowledgments before submitting.",
        ),
      );
      return;
    }

    setSubmitting(true);
    setFormError("");

    try {
      const response = await fetch("/api/recruitment/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: idempotencyKeyRef.current,
          startedAt: startedAtRef.current,
          website: form.website,
          locale: lang,
          fullName: form.fullName,
          email: form.email,
          whatsapp: form.whatsapp,
          universityId: form.isOtherUniversity ? null : form.universityId,
          universityName: form.universityName,
          isOtherUniversity: form.isOtherUniversity,
          faculty: form.faculty,
          department: form.department,
          academicYear: form.academicYear,
          governorate: form.governorate,
          isGroupAdmin: form.isGroupAdmin,
          groupName: form.isGroupAdmin ? form.groupName : null,
          groupPlatform: form.isGroupAdmin ? form.groupPlatform : null,
          groupMemberCount: form.isGroupAdmin
            ? Number(form.groupMemberCount)
            : null,
          inStudentActivity: form.inStudentActivity,
          activityName: form.inStudentActivity ? form.activityName : null,
          activityRole: form.inStudentActivity ? form.activityRole : null,
          estimatedReach: form.estimatedReach,
          marketingChannels: form.marketingChannels,
          hasExperience: form.hasExperience,
          experienceSummary: form.hasExperience ? form.experienceSummary : null,
          socialLinks: form.socialLinks.map((s) => s.trim()).filter(Boolean),
          weeklyAvailability: form.weeklyAvailability,
          answers: form.answers,
          agreements: form.agreements,
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.ok) {
        if (data.fieldErrors && typeof data.fieldErrors === "object") {
          setFieldErrors(data.fieldErrors);
        }
        setFormError(
          data.error ||
            t(
              "تعذّر إرسال الطلب. يرجى مراجعة البيانات والمحاولة مرة أخرى.",
              "Could not submit your application. Please review your details and try again.",
            ),
        );
        return;
      }

      try {
        sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {}

      setSuccess({
        referenceCode: data.referenceCode,
        firstName: data.firstName,
        status: data.status,
        statusToken: data.statusToken ?? null,
        emailDelivery: data.emailDelivery ?? "skipped",
        responseTimeAr: data.responseTimeAr ?? null,
        responseTimeEn: data.responseTimeEn ?? null,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setFormError(
        t(
          "حدث خطأ في الاتصال بالشبكة. تأكد من اتصالك بالإنترنت وأعد المحاولة.",
          "Network error while submitting. Check your connection and try again.",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  }

  function toggleChannel(channel: string) {
    setForm((prev) => {
      const exists = prev.marketingChannels.includes(channel);
      return {
        ...prev,
        marketingChannels: exists
          ? prev.marketingChannels.filter((c) => c !== channel)
          : [...prev.marketingChannels, channel],
      };
    });
  }

  // Application Success Page (Section 6)
  if (success) {
    const statusUrl = success.statusToken
      ? `${typeof window !== "undefined" ? window.location.origin : ""}${basePath}/status?token=${encodeURIComponent(success.statusToken)}&lang=${lang}`
      : null;
    const statusLabel = STATUS_LABELS[success.status][lang];
    const configuredResponseTime = en
      ? success.responseTimeEn
      : success.responseTimeAr;

    return (
      <section className="recruit-form-card" aria-live="polite">
        <span
          className="recruit-badge tone-success"
          style={{ marginBottom: 14 }}
        >
          {t("تم استلام الطلب بنجاح", "Application Submitted")}
        </span>

        <h1
          style={{
            fontSize: "clamp(1.65rem, 3vw, 2.25rem)",
            margin: "0 0 12px",
          }}
        >
          {t(
            "أنت الآن على بُعد خطوة واحدة من أن تصبح سفيرًا لأكاديمية المنصور!",
            "You're one step closer to becoming an El Mansour Ambassador!",
          )}
        </h1>

        <p
          style={{
            color: "var(--ink-muted)",
            fontSize: "16px",
            marginBottom: 20,
          }}
        >
          {t(
            `شكرًا لك يا ${success.firstName} على تقديمك في برنامج سفراء أكاديمية المنصور. تم تسجيل طلبك بنجاح وهو الآن ضمن قائمة المراجعة.`,
            `Thank you, ${success.firstName}, for applying to the El Mansour Academy Campus Ambassador Program. Your submission has been securely recorded.`,
          )}
        </p>

        <div className="recruit-status-box">
          <div className="recruit-review-dl">
            <div>
              <dt>
                {t("الرقم المرجعي للطلب", "Application Reference Number")}
              </dt>
              <dd className="recruit-ref-code" dir="ltr">
                {success.referenceCode}
              </dd>
            </div>
            <div>
              <dt>{t("حالة الطلب الحالية", "Current Application Status")}</dt>
              <dd style={{ marginTop: 6 }}>
                <span className="recruit-badge tone-info">{statusLabel}</span>
              </dd>
            </div>
          </div>
        </div>

        <div className="recruit-review-block">
          <div className="recruit-review-head">
            <h3>{t("ماذا يحدث بعد ذلك؟", "Review Process & Next Steps")}</h3>
          </div>
          <ol
            style={{
              margin: 0,
              paddingInlineStart: 20,
              color: "var(--ink-muted)",
              lineHeight: 1.9,
              fontSize: 15,
            }}
          >
            <li>
              {t(
                "يراجع فريق أكاديمية المنصور جميع البيانات والإجابات المقدمة يدويًا وبعناية.",
                "The El Mansour Academy team reviews every application and written response individually.",
              )}
            </li>
            <li>
              {t(
                "قد نتواصل معك عبر البريد الإلكتروني أو واتساب لطلب معلومات إضافية أو تحديد مقابلة قصيرة.",
                "We may reach out via email or WhatsApp to request additional details or schedule a short interview.",
              )}
            </li>
            <li>
              {t(
                "في حال القبول، سيتم تزويدك بشروط العمولات المعتمدة وتفعيل حساب السفير والكود الترويجي الخاص بك.",
                "If accepted, you will receive approved commission terms along with your ambassador account activation and personal promotional code.",
              )}
            </li>
          </ol>
          {configuredResponseTime && (
            <p
              style={{
                marginTop: 14,
                fontWeight: 700,
                color: "var(--navy)",
                fontSize: 14,
              }}
            >
              {configuredResponseTime}
            </p>
          )}
        </div>

        {statusUrl && (
          <div className="recruit-alert is-info" style={{ marginTop: 18 }}>
            <div style={{ marginBottom: 8 }}>
              {t(
                "رابط المتابعة الآمن الخاص بك (احتفظ به في مكان خاص — لا يمكن عرض حالة طلبك بالرقم المرجعي وحده):",
                "Your private status verification link (keep it confidential — application details are never exposed by reference number alone):",
              )}
            </div>
            <div
              dir="ltr"
              style={{
                background: "#ffffff",
                border: "1px solid #e2cbb0",
                borderRadius: 8,
                padding: "8px 10px",
                fontSize: 13,
                wordBreak: "break-all",
                marginBottom: 10,
              }}
            >
              {statusUrl}
            </div>
            <div className="recruit-hero-actions">
              <button
                type="button"
                className="recruit-btn-outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(statusUrl);
                    setCopiedLink(true);
                  } catch {}
                }}
              >
                {copiedLink
                  ? t("تم نسخ الرابط ✓", "Link Copied ✓")
                  : t("نسخ رابط المتابعة", "Copy Private Status Link")}
              </button>
              <Link
                className="recruit-btn-outline"
                href={`${basePath}/status?token=${encodeURIComponent(success.statusToken!)}&lang=${lang}`}
              >
                {t("عرض صفحة الحالة الآن", "Open Status Page")}
              </Link>
            </div>
          </div>
        )}

        {success.emailDelivery === "sent" && (
          <p className="recruit-help" style={{ marginTop: 10 }}>
            {t(
              "تم إرسال نسخة من تأكيد الطلب ورابط المتابعة الآمن إلى بريدك الإلكتروني.",
              "A confirmation email with your private status verification link has been sent to your inbox.",
            )}
          </p>
        )}

        <div className="recruit-form-nav">
          <a className="recruit-btn" href={academyOrigin + "/"}>
            {t("العودة إلى موقع أكاديمية المنصور", "Visit El Mansour Academy")}
          </a>
          <Link
            className="recruit-btn-outline"
            href={withLang(basePath || "/", lang)}
          >
            {t("العودة إلى صفحة البرنامج", "Back to Program Overview")}
          </Link>
        </div>
      </section>
    );
  }

  if (!applicationsOpen) {
    return (
      <section className="recruit-form-card">
        <h1>{t("التقديم مغلق حاليًا", "Applications Are Currently Closed")}</h1>
        <p style={{ color: "var(--ink-muted)", marginBottom: 20 }}>
          {t(
            "شكرًا لاهتمامك ببرنامج سفراء أكاديمية المنصور. تم إغلاق استقبال الطلبات الجديدة للدفعة الحالية مؤقتًا.",
            "Thank you for your interest in the El Mansour Campus Ambassador Program. New submissions are temporarily closed for this cycle.",
          )}
        </p>
        <div className="recruit-hero-actions">
          <Link className="recruit-btn" href={withLang(basePath || "/", lang)}>
            {t("العودة إلى صفحة البرنامج", "Return to Program Page")}
          </Link>
          <Link
            className="recruit-btn-outline"
            href={withLang(`${basePath}/status`, lang)}
          >
            {t("متابعة طلب سابق", "Check Existing Application")}
          </Link>
        </div>
      </section>
    );
  }

  const stepLabels = [
    { num: 1 as const, label: t("البيانات الشخصية", "Personal Info") },
    { num: 2 as const, label: t("المجتمع والوصول", "Community & Reach") },
    { num: 3 as const, label: t("العقلية التسويقية", "Marketing Mindset") },
    { num: 4 as const, label: t("المراجعة والإقرار", "Review & Submit") },
  ];

  const categoryLabel = (cat: string) =>
    UNIVERSITY_CATEGORIES.find((c) => c.value === cat)?.[lang] ?? cat;

  return (
    <section className="recruit-form-card">
      <div style={{ marginBottom: 20 }}>
        <span className="recruit-eyebrow">
          {t(
            "استمارة التقديم · 3–5 دقائق",
            "Ambassador Application · 3–5 mins",
          )}
        </span>
        <h1
          style={{ fontSize: "clamp(1.6rem, 3vw, 2.15rem)", margin: "0 0 6px" }}
        >
          {t(
            "التقديم لبرنامج سفراء أكاديمية المنصور",
            "Apply to Become a Campus Ambassador",
          )}
        </h1>
        <p style={{ margin: 0, color: "var(--ink-muted)", fontSize: 15 }}>
          {t(
            "الحقول المميزة بعلامة (*) مطلوبة. إجاباتك المختصرة والواضحة تساعدنا في التعرف عليك بشكل أفضل.",
            "Fields marked with (*) are required. Concise, genuine answers help our team review your profile quickly.",
          )}
        </p>
      </div>

      {draftRestored && (
        <div
          className="recruit-alert is-info"
          role="status"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <span>
            {t(
              "تم استرجاع المسودة المؤقتة (لأمانك، لم يتم حفظ بريدك الإلكتروني أو رقم واتساب).",
              "Recovered your temporary session draft (for your privacy, email and WhatsApp are not stored).",
            )}
          </span>
          <button
            type="button"
            className="recruit-btn-subtle"
            onClick={clearDraft}
          >
            {t("مسح المسودة", "Clear Draft")}
          </button>
        </div>
      )}

      {/* Progress Indicator */}
      <ol
        className="recruit-stepper"
        aria-label={t("خطوات التقديم", "Application steps")}
      >
        {stepLabels.map((item) => {
          const isActive = step === item.num;
          const isDone = step > item.num;
          const clickable = item.num <= maxVisitedStep && item.num !== step;
          return (
            <li key={item.num}>
              <button
                type="button"
                className={`recruit-step-btn${isActive ? " is-active" : ""}${isDone ? " is-done" : ""}`}
                disabled={!clickable}
                aria-current={isActive ? "step" : undefined}
                onClick={() => {
                  if (clickable) {
                    setFormError("");
                    setStep(item.num);
                  }
                }}
              >
                <span className="recruit-step-dot" aria-hidden="true">
                  {isDone ? "✓" : item.num}
                </span>
                <span>{item.label}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="recruit-progress-bar" aria-hidden="true">
        <div
          className="recruit-progress-fill"
          style={{ width: `${(step / 4) * 100}%` }}
        />
      </div>

      {formError && (
        <div
          id="recruit-errors"
          tabIndex={-1}
          className="recruit-alert is-error"
          role="alert"
        >
          {formError}
          <ul>
            {Object.entries(fieldErrors).map(([key, value]) => (
              <li key={key}>
                <a
                  href={"#error-" + key}
                  onClick={(e) => {
                    const el = Array.from(
                      document.querySelectorAll<HTMLElement>("[data-field]"),
                    ).find((el) => el.dataset.field === key);
                    if (el) {
                      e.preventDefault();
                      el.focus();
                      el.scrollIntoView({ block: "center" });
                    }
                  }}
                >
                  {value}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Anti-bot honeypot field (hidden from assistive tech & humans) */}
      <div className="recruit-sr-only" aria-hidden="true">
        <label htmlFor="recruit-website-hp">Website</label>
        <input
          id="recruit-website-hp"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={form.website}
          onChange={(e) => setForm((p) => ({ ...p, website: e.target.value }))}
        />
      </div>

      {/* STEP 1: Personal Information */}
      {step === 1 && (
        <div className="recruit-field-grid">
          <div className="recruit-field full">
            <label className="recruit-label" htmlFor="fullName">
              <span>
                {t("الاسم بالكامل", "Full Name")}{" "}
                <span className="recruit-req">*</span>
              </span>
            </label>
            <input
              id="fullName"
              {...validation("fullName")}
              type="text"
              className={`recruit-input${fieldErrors.fullName ? " has-error" : ""}`}
              value={form.fullName}
              maxLength={160}
              autoComplete="name"
              placeholder={t(
                "مثال: أحمد محمد حسن",
                "e.g., Ahmed Mohamed Hassan",
              )}
              onChange={(e) =>
                setForm((p) => ({ ...p, fullName: e.target.value }))
              }
            />
            {fieldErrors.fullName && (
              <span className="recruit-field-error" id={"error-" + "fullName"}>
                {fieldErrors.fullName}
              </span>
            )}
          </div>

          <div className="recruit-field">
            <label className="recruit-label" htmlFor="email">
              <span>
                {t("البريد الإلكتروني", "Email Address")}{" "}
                <span className="recruit-req">*</span>
              </span>
            </label>
            <input
              id="email"
              {...validation("email")}
              type="email"
              dir="ltr"
              className={`recruit-input${fieldErrors.email ? " has-error" : ""}`}
              value={form.email}
              maxLength={255}
              autoComplete="email"
              placeholder="name@example.com"
              onChange={(e) =>
                setForm((p) => ({ ...p, email: e.target.value }))
              }
            />
            {fieldErrors.email && (
              <span className="recruit-field-error" id={"error-" + "email"}>
                {fieldErrors.email}
              </span>
            )}
          </div>

          <div className="recruit-field">
            <label className="recruit-label" htmlFor="whatsapp">
              <span>
                {t("رقم الواتساب", "WhatsApp Number")}{" "}
                <span className="recruit-req">*</span>
              </span>
            </label>
            <input
              id="whatsapp"
              {...validation("whatsapp")}
              type="tel"
              dir="ltr"
              className={`recruit-input${fieldErrors.whatsapp ? " has-error" : ""}`}
              value={form.whatsapp}
              maxLength={24}
              autoComplete="tel"
              placeholder="01012345678"
              onChange={(e) =>
                setForm((p) => ({ ...p, whatsapp: e.target.value }))
              }
            />
            {fieldErrors.whatsapp && (
              <span className="recruit-field-error" id={"error-" + "whatsapp"}>
                {fieldErrors.whatsapp}
              </span>
            )}
          </div>

          {/* Searchable University Dropdown */}
          <div className="recruit-field full" ref={comboRef}>
            <label className="recruit-label" htmlFor="universitySearch">
              <span>
                {t("الجامعة / المعهد", "University / Institute")}{" "}
                <span className="recruit-req">*</span>
              </span>
              <span className="recruit-opt">
                {t(
                  "حكومية · أهلية · خاصة · تكنولوجية · معاهد",
                  "Public · Private · Tech · Institutes",
                )}
              </span>
            </label>
            <div className="recruit-combo">
              <input
                id="universitySearch"
                {...(!form.isOtherUniversity
                  ? validation("universityName")
                  : {})}
                type="text"
                role="combobox"
                aria-expanded={uniDropdownOpen}
                aria-controls="university-listbox"
                aria-autocomplete="list"
                className={`recruit-input${!form.isOtherUniversity && fieldErrors.universityName ? " has-error" : ""}`}
                value={uniSearch}
                placeholder={t(
                  "ابحث باسم جامعتك (مثال: القاهرة، المنصورة، GUC، التكنولوجية...)",
                  "Search your university (e.g., Cairo, Mansoura, GUC, Technological...)",
                )}
                onFocus={() => setUniDropdownOpen(true)}
                onChange={(e) => {
                  setUniSearch(e.target.value);
                  setUniDropdownOpen(true);
                  if (form.isOtherUniversity) {
                    setForm((p) => ({ ...p, universityName: e.target.value }));
                  } else {
                    setForm((p) => ({
                      ...p,
                      universityId: null,
                      universityName: "",
                    }));
                  }
                }}
              />

              {uniDropdownOpen && (
                <div
                  id="university-listbox"
                  role="listbox"
                  className="recruit-combo-list"
                >
                  {filteredUniversities.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      role="option"
                      aria-selected={form.universityId === u.id}
                      className={`recruit-combo-item${form.universityId === u.id ? " is-selected" : ""}`}
                      onClick={() => {
                        setForm((p) => ({
                          ...p,
                          universityId: u.id,
                          universityName: u.name,
                          isOtherUniversity: false,
                          faculty: "",
                          facultyCustomMode: u.faculties.length === 0,
                          governorate: p.governorate || u.governorate || "",
                        }));
                        setUniSearch(
                          en && u.nameEn ? `${u.nameEn} (${u.name})` : u.name,
                        );
                        setUniDropdownOpen(false);
                      }}
                    >
                      <span>{en && u.nameEn ? u.nameEn : u.name}</span>
                      <small>{categoryLabel(u.category)}</small>
                    </button>
                  ))}

                  <button
                    type="button"
                    role="option"
                    aria-selected={form.isOtherUniversity}
                    className={`recruit-combo-item${form.isOtherUniversity ? " is-selected" : ""}`}
                    onClick={() => {
                      setForm((p) => ({
                        ...p,
                        universityId: null,
                        universityName: uniSearch.trim(),
                        isOtherUniversity: true,
                        faculty: "",
                        facultyCustomMode: true,
                      }));
                      setUniDropdownOpen(false);
                    }}
                  >
                    <span>
                      {t(
                        "أخرى (إدخال اسم الجامعة يدويًا)",
                        "Other (enter custom university)",
                      )}
                    </span>
                    <small>{t("مخصص", "Custom")}</small>
                  </button>
                </div>
              )}
            </div>

            {form.isOtherUniversity && (
              <div style={{ marginTop: 10 }}>
                <label className="recruit-label" htmlFor="otherUniversityName">
                  <span>
                    {t(
                      "اكتب اسم الجامعة أو المعهد",
                      "Enter University or Institute Name",
                    )}{" "}
                    <span className="recruit-req">*</span>
                  </span>
                </label>
                <input
                  id="otherUniversityName"
                  {...validation("universityName")}
                  type="text"
                  className={`recruit-input${fieldErrors.universityName ? " has-error" : ""}`}
                  maxLength={180}
                  value={form.universityName}
                  placeholder={t(
                    "اسم الجامعة أو المعهد بالكامل",
                    "Full university or institute name",
                  )}
                  onChange={(e) => {
                    setForm((p) => ({ ...p, universityName: e.target.value }));
                    setUniSearch(e.target.value);
                  }}
                />
              </div>
            )}

            {fieldErrors.universityName && (
              <span
                className="recruit-field-error"
                id={"error-" + "universityName"}
              >
                {fieldErrors.universityName}
              </span>
            )}
          </div>

          {/* Faculty (dropdown for known university + custom fallback) */}
          <div className="recruit-field">
            <label className="recruit-label" htmlFor="faculty">
              <span>
                {t("الكلية", "Faculty")} <span className="recruit-req">*</span>
              </span>
            </label>
            {selectedUniversity &&
            selectedUniversity.faculties.length > 0 &&
            !form.facultyCustomMode ? (
              <select
                id="faculty"
                {...validation("faculty")}
                className={`recruit-select${fieldErrors.faculty ? " has-error" : ""}`}
                value={form.faculty}
                onChange={(e) => {
                  if (e.target.value === "__other__") {
                    setForm((p) => ({
                      ...p,
                      faculty: "",
                      facultyCustomMode: true,
                    }));
                  } else {
                    setForm((p) => ({ ...p, faculty: e.target.value }));
                  }
                }}
              >
                <option value="">
                  {t("اختر الكلية", "Select your faculty")}
                </option>
                {selectedUniversity.faculties.map((fac) => (
                  <option key={fac} value={fac}>
                    {fac}
                  </option>
                ))}
                <option value="__other__">
                  {t("كلية أخرى...", "Other faculty...")}
                </option>
              </select>
            ) : (
              <div>
                <input
                  id="faculty"
                  {...validation("faculty")}
                  type="text"
                  className={`recruit-input${fieldErrors.faculty ? " has-error" : ""}`}
                  maxLength={180}
                  value={form.faculty}
                  placeholder={t(
                    "مثال: كلية الحاسبات والمعلومات",
                    "e.g., Computer Science / Engineering",
                  )}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, faculty: e.target.value }))
                  }
                />
                {selectedUniversity &&
                  selectedUniversity.faculties.length > 0 && (
                    <button
                      type="button"
                      className="recruit-btn-subtle"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          faculty: "",
                          facultyCustomMode: false,
                        }))
                      }
                    >
                      {t(
                        "العودة لقائمة كليات الجامعة",
                        "Choose from university list",
                      )}
                    </button>
                  )}
              </div>
            )}
            {fieldErrors.faculty && (
              <span className="recruit-field-error" id={"error-" + "faculty"}>
                {fieldErrors.faculty}
              </span>
            )}
          </div>

          <div className="recruit-field">
            <label className="recruit-label" htmlFor="department">
              <span>{t("القسم / التخصص", "Department / Major")}</span>
              <span className="recruit-opt">{t("اختياري", "Optional")}</span>
            </label>
            <input
              id="department"
              type="text"
              className="recruit-input"
              maxLength={180}
              value={form.department}
              placeholder={t(
                "مثال: علوم حاسب، اتصالات...",
                "e.g., CS, Communications...",
              )}
              onChange={(e) =>
                setForm((p) => ({ ...p, department: e.target.value }))
              }
            />
          </div>

          <div className="recruit-field">
            <label className="recruit-label" htmlFor="academicYear">
              <span>
                {t("السنة الدراسية", "Academic Year")}{" "}
                <span className="recruit-req">*</span>
              </span>
            </label>
            <select
              id="academicYear"
              {...validation("academicYear")}
              className={`recruit-select${fieldErrors.academicYear ? " has-error" : ""}`}
              value={form.academicYear}
              onChange={(e) =>
                setForm((p) => ({ ...p, academicYear: e.target.value }))
              }
            >
              <option value="">
                {t("اختر السنة الدراسية", "Select academic year")}
              </option>
              {ACADEMIC_YEARS.map((yr) => (
                <option key={yr.value} value={yr.value}>
                  {yr[lang]}
                </option>
              ))}
            </select>
            {fieldErrors.academicYear && (
              <span
                className="recruit-field-error"
                id={"error-" + "academicYear"}
              >
                {fieldErrors.academicYear}
              </span>
            )}
          </div>

          <div className="recruit-field">
            <label className="recruit-label" htmlFor="governorate">
              <span>{t("المحافظة", "Governorate")}</span>
              <span className="recruit-opt">{t("اختياري", "Optional")}</span>
            </label>
            <select
              id="governorate"
              className="recruit-select"
              value={form.governorate}
              onChange={(e) =>
                setForm((p) => ({ ...p, governorate: e.target.value }))
              }
            >
              <option value="">
                {t("اختر المحافظة", "Select governorate")}
              </option>
              {EGYPTIAN_GOVERNORATES.map((gov) => (
                <option key={gov.en} value={gov.ar}>
                  {gov[lang]}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* STEP 2: Community & Reach */}
      {step === 2 && (
        <div className="recruit-field-grid">
          <div className="recruit-field full">
            <span className="recruit-label">
              {t(
                "هل أنت حاليًا أدمن أو مشرف في أي جروب طلابي؟",
                "Are you currently an admin or moderator of any student group?",
              )}
            </span>
            <div className="recruit-choice-row" role="radiogroup">
              {[
                { val: true, label: t("نعم", "Yes") },
                { val: false, label: t("لا", "No") },
              ].map((opt) => (
                <label
                  key={String(opt.val)}
                  className={`recruit-pill${form.isGroupAdmin === opt.val ? " is-checked" : ""}`}
                >
                  <input
                    type="radio"
                    name="isGroupAdmin"
                    checked={form.isGroupAdmin === opt.val}
                    onChange={() =>
                      setForm((p) => ({ ...p, isGroupAdmin: opt.val }))
                    }
                  />
                  {opt.label}
                </label>
              ))}
            </div>
          </div>

          {form.isGroupAdmin && (
            <div className="recruit-field full">
              <div className="recruit-conditional">
                <div className="recruit-field full">
                  <label className="recruit-label" htmlFor="groupName">
                    <span>
                      {t("اسم الجروب الطلابي", "Student Group Name")}{" "}
                      <span className="recruit-req">*</span>
                    </span>
                  </label>
                  <input
                    id="groupName"
                    {...validation("groupName")}
                    type="text"
                    className={`recruit-input${fieldErrors.groupName ? " has-error" : ""}`}
                    maxLength={200}
                    value={form.groupName}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, groupName: e.target.value }))
                    }
                  />
                  {fieldErrors.groupName && (
                    <span
                      className="recruit-field-error"
                      id={"error-" + "groupName"}
                    >
                      {fieldErrors.groupName}
                    </span>
                  )}
                </div>

                <div className="recruit-field">
                  <label className="recruit-label" htmlFor="groupPlatform">
                    <span>
                      {t("المنصة", "Platform")}{" "}
                      <span className="recruit-req">*</span>
                    </span>
                  </label>
                  <select
                    id="groupPlatform"
                    {...validation("groupPlatform")}
                    className="recruit-select"
                    value={form.groupPlatform}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, groupPlatform: e.target.value }))
                    }
                  >
                    {GROUP_PLATFORMS.map((pl) => (
                      <option key={pl.value} value={pl.value}>
                        {pl[lang]}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.groupPlatform && (
                    <span
                      className="recruit-field-error"
                      id={"error-" + "groupPlatform"}
                    >
                      {fieldErrors.groupPlatform}
                    </span>
                  )}
                </div>

                <div className="recruit-field">
                  <label className="recruit-label" htmlFor="groupMemberCount">
                    <span>
                      {t("العدد التقريبي للأعضاء", "Approximate Member Count")}{" "}
                      <span className="recruit-req">*</span>
                    </span>
                  </label>
                  <input
                    id="groupMemberCount"
                    {...validation("groupMemberCount")}
                    type="number"
                    min={1}
                    max={2000000}
                    className={`recruit-input${fieldErrors.groupMemberCount ? " has-error" : ""}`}
                    value={form.groupMemberCount}
                    placeholder="250"
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        groupMemberCount: e.target.value,
                      }))
                    }
                  />
                  {fieldErrors.groupMemberCount && (
                    <span
                      className="recruit-field-error"
                      id={"error-" + "groupMemberCount"}
                    >
                      {fieldErrors.groupMemberCount}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="recruit-field full">
            <span className="recruit-label">
              {t(
                "هل تشارك حاليًا في أي نشاط طلابي أو أسرة أو منظمة جامعية؟",
                "Are you currently involved in any student activity or university organization?",
              )}
            </span>
            <div className="recruit-choice-row" role="radiogroup">
              {[
                { val: true, label: t("نعم", "Yes") },
                { val: false, label: t("لا", "No") },
              ].map((opt) => (
                <label
                  key={String(opt.val)}
                  className={`recruit-pill${form.inStudentActivity === opt.val ? " is-checked" : ""}`}
                >
                  <input
                    type="radio"
                    name="inStudentActivity"
                    checked={form.inStudentActivity === opt.val}
                    onChange={() =>
                      setForm((p) => ({ ...p, inStudentActivity: opt.val }))
                    }
                  />
                  {opt.label}
                </label>
              ))}
            </div>
          </div>

          {form.inStudentActivity && (
            <div className="recruit-field full">
              <div className="recruit-conditional">
                <div className="recruit-field">
                  <label className="recruit-label" htmlFor="activityName">
                    <span>
                      {t("اسم النشاط أو المنظمة", "Organization Name")}{" "}
                      <span className="recruit-req">*</span>
                    </span>
                  </label>
                  <input
                    id="activityName"
                    {...validation("activityName")}
                    type="text"
                    maxLength={200}
                    className={`recruit-input${fieldErrors.activityName ? " has-error" : ""}`}
                    value={form.activityName}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, activityName: e.target.value }))
                    }
                  />
                  {fieldErrors.activityName && (
                    <span
                      className="recruit-field-error"
                      id={"error-" + "activityName"}
                    >
                      {fieldErrors.activityName}
                    </span>
                  )}
                </div>
                <div className="recruit-field">
                  <label className="recruit-label" htmlFor="activityRole">
                    <span>
                      {t("دورك الحالي", "Current Role")}{" "}
                      <span className="recruit-req">*</span>
                    </span>
                  </label>
                  <input
                    id="activityRole"
                    {...validation("activityRole")}
                    type="text"
                    maxLength={120}
                    className={`recruit-input${fieldErrors.activityRole ? " has-error" : ""}`}
                    value={form.activityRole}
                    placeholder={t(
                      "مثال: PR Head، عضو تسويق...",
                      "e.g., PR Head, Marketing Member...",
                    )}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, activityRole: e.target.value }))
                    }
                  />
                  {fieldErrors.activityRole && (
                    <span
                      className="recruit-field-error"
                      id={"error-" + "activityRole"}
                    >
                      {fieldErrors.activityRole}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="recruit-field full">
            <span className="recruit-label">
              <span>
                {t(
                  "كم عدد الطلاب الذين يمكنك الوصول إليهم شخصيًا تقريبًا؟",
                  "Approximately how many students can you personally reach?",
                )}{" "}
                <span className="recruit-req">*</span>
              </span>
            </span>
            <div className="recruit-choice-row" role="radiogroup">
              {ESTIMATED_REACH_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  className={`recruit-pill${form.estimatedReach === opt.value ? " is-checked" : ""}`}
                >
                  <input
                    type="radio"
                    name="estimatedReach"
                    {...validation("estimatedReach")}
                    checked={form.estimatedReach === opt.value}
                    onChange={() =>
                      setForm((p) => ({ ...p, estimatedReach: opt.value }))
                    }
                  />
                  {opt[lang]}
                </label>
              ))}
            </div>
            {fieldErrors.estimatedReach && (
              <span
                className="recruit-field-error"
                id={"error-" + "estimatedReach"}
              >
                {fieldErrors.estimatedReach}
              </span>
            )}
          </div>

          <div className="recruit-field full">
            <span className="recruit-label">
              <span>
                {t(
                  "ما قنوات التسويق التي يمكنك استخدامها؟ (يمكنك اختيار أكثر من قناة)",
                  "Which marketing channels can you use? (Select all that apply)",
                )}{" "}
                <span className="recruit-req">*</span>
              </span>
            </span>
            <div className="recruit-choice-row">
              {MARKETING_CHANNELS.map((ch) => {
                const checked = form.marketingChannels.includes(ch.value);
                return (
                  <label
                    key={ch.value}
                    className={`recruit-pill${checked ? " is-checked" : ""}`}
                  >
                    <input
                      type="checkbox"
                      {...validation("marketingChannels")}
                      checked={checked}
                      onChange={() => toggleChannel(ch.value)}
                    />
                    {ch[lang]}
                  </label>
                );
              })}
            </div>
            {fieldErrors.marketingChannels && (
              <span
                className="recruit-field-error"
                id={"error-" + "marketingChannels"}
              >
                {fieldErrors.marketingChannels}
              </span>
            )}
          </div>

          <div className="recruit-field full">
            <span className="recruit-label">
              {t(
                "هل لديك خبرة سابقة في التسويق أو المبيعات؟",
                "Do you have previous marketing or sales experience?",
              )}
            </span>
            <div className="recruit-choice-row" role="radiogroup">
              {[
                { val: true, label: t("نعم", "Yes") },
                { val: false, label: t("لا", "No") },
              ].map((opt) => (
                <label
                  key={String(opt.val)}
                  className={`recruit-pill${form.hasExperience === opt.val ? " is-checked" : ""}`}
                >
                  <input
                    type="radio"
                    name="hasExperience"
                    checked={form.hasExperience === opt.val}
                    onChange={() =>
                      setForm((p) => ({ ...p, hasExperience: opt.val }))
                    }
                  />
                  {opt.label}
                </label>
              ))}
            </div>
          </div>

          {form.hasExperience && (
            <div className="recruit-field full">
              <label className="recruit-label" htmlFor="experienceSummary">
                <span>
                  {t(
                    "صف خبرتك السابقة باختصار",
                    "Brief experience description",
                  )}
                </span>
                <span className="recruit-opt">
                  {form.experienceSummary.length}/800 ·{" "}
                  {t("اختياري", "Optional")}
                </span>
              </label>
              <textarea
                id="experienceSummary"
                className="recruit-textarea"
                maxLength={800}
                value={form.experienceSummary}
                placeholder={t(
                  "اذكر باختصار أي تجربة تسويق أو نشاط ترويجي شاركت فيه سابقًا...",
                  "Briefly mention any marketing, outreach, or sales experience...",
                )}
                onChange={(e) =>
                  setForm((p) => ({ ...p, experienceSummary: e.target.value }))
                }
              />
            </div>
          )}

          <div className="recruit-field full">
            <span className="recruit-label">
              <span>
                {t(
                  "روابط حسابات التواصل أو المجتمعات العامة",
                  "Social Media or Public Community Links",
                )}
              </span>
              <span className="recruit-opt">
                {t("اختياري · حتى 5 روابط", "Optional · up to 5")}
              </span>
            </span>
            <p
              id="social-help"
              className="recruit-help"
              style={{ margin: "0 0 8px" }}
            >
              {t(
                "شارك فقط الروابط العامة (مثل لينكدإن أو فيسبوك أو قناة عامة). لن نطلب أبدًا الوصول إلى جروبات خاصة أو بيانات دخول.",
                "Provide public profile or community links only. We never ask for access to private groups or social media credentials.",
              )}
            </p>
            <div style={{ display: "grid", gap: 8 }}>
              {form.socialLinks.map((link, idx) => (
                <div key={idx} style={{ display: "flex", gap: 8 }}>
                  <input
                    type="url"
                    dir="ltr"
                    className="recruit-input"
                    value={link}
                    {...validation("socialLinks", "social-help")}
                    placeholder="https://..."
                    aria-label={t(
                      `رابط عام ${idx + 1}`,
                      `Public link ${idx + 1}`,
                    )}
                    onChange={(e) => {
                      const next = [...form.socialLinks];
                      next[idx] = e.target.value;
                      setForm((p) => ({ ...p, socialLinks: next }));
                    }}
                  />
                  {form.socialLinks.length > 1 && (
                    <button
                      type="button"
                      className="recruit-btn-outline"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          socialLinks: p.socialLinks.filter(
                            (_, i) => i !== idx,
                          ),
                        }))
                      }
                    >
                      {t("حذف", "Remove")}
                    </button>
                  )}
                </div>
              ))}
              {form.socialLinks.length < 5 && (
                <button
                  type="button"
                  className="recruit-btn-subtle"
                  style={{ justifySelf: "start" }}
                  onClick={() =>
                    setForm((p) => ({
                      ...p,
                      socialLinks: [...p.socialLinks, ""],
                    }))
                  }
                >
                  + {t("إضافة رابط آخر", "Add another link")}
                </button>
              )}
            </div>
            {fieldErrors.socialLinks && (
              <span
                className="recruit-field-error"
                id={"error-" + "socialLinks"}
              >
                {fieldErrors.socialLinks}
              </span>
            )}
          </div>
        </div>
      )}

      {/* STEP 3: Marketing Mindset */}
      {step === 3 && (
        <div className="recruit-field-grid">
          {MINDSET_QUESTIONS.map((q) => {
            const val = form.answers[q.key];
            const errKey = `answers.${q.key}`;
            return (
              <div key={q.key} className="recruit-field full">
                <label className="recruit-label" htmlFor={`q-${q.key}`}>
                  <span>
                    {q[lang]} <span className="recruit-req">*</span>
                  </span>
                  <span className="recruit-opt">
                    {val.length}/{q.maxLength}
                  </span>
                </label>
                <textarea
                  id={`q-${q.key}`}
                  {...validation(errKey)}
                  className={`recruit-textarea${fieldErrors[errKey] ? " has-error" : ""}`}
                  maxLength={q.maxLength}
                  value={val}
                  placeholder={en ? q.placeholderEn : q.placeholderAr}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      answers: { ...p.answers, [q.key]: e.target.value },
                    }))
                  }
                />
                {fieldErrors[errKey] && (
                  <span className="recruit-field-error" id={"error-" + errKey}>
                    {fieldErrors[errKey]}
                  </span>
                )}
              </div>
            );
          })}

          <div className="recruit-field full">
            <span className="recruit-label">
              <span>
                {t(
                  "كم ساعة يمكنك تخصيصها لبرنامج السفراء أسبوعيًا؟",
                  "How much time can you dedicate to the ambassador program each week?",
                )}{" "}
                <span className="recruit-req">*</span>
              </span>
            </span>
            <div className="recruit-choice-row" role="radiogroup">
              {WEEKLY_AVAILABILITY_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  className={`recruit-pill${form.weeklyAvailability === opt.value ? " is-checked" : ""}`}
                >
                  <input
                    type="radio"
                    name="weeklyAvailability"
                    {...validation("weeklyAvailability")}
                    checked={form.weeklyAvailability === opt.value}
                    onChange={() =>
                      setForm((p) => ({ ...p, weeklyAvailability: opt.value }))
                    }
                  />
                  {opt[lang]}
                </label>
              ))}
            </div>
            {fieldErrors.weeklyAvailability && (
              <span
                className="recruit-field-error"
                id={"error-" + "weeklyAvailability"}
              >
                {fieldErrors.weeklyAvailability}
              </span>
            )}
          </div>
        </div>
      )}

      {/* STEP 4: Review & Agreement */}
      {step === 4 && (
        <div>
          <div className="recruit-review-block">
            <div className="recruit-review-head">
              <h3>
                {t(
                  "1. البيانات الشخصية والجامعية",
                  "1. Personal & University Information",
                )}
              </h3>
              <button
                type="button"
                className="recruit-btn-subtle"
                onClick={() => setStep(1)}
              >
                {t("تعديل", "Edit")}
              </button>
            </div>
            <dl className="recruit-review-dl">
              <div>
                <dt>{t("الاسم بالكامل", "Full Name")}</dt>
                <dd>{form.fullName}</dd>
              </div>
              <div>
                <dt>{t("البريد الإلكتروني", "Email")}</dt>
                <dd dir="ltr">{form.email}</dd>
              </div>
              <div>
                <dt>{t("رقم الواتساب", "WhatsApp")}</dt>
                <dd dir="ltr">{form.whatsapp}</dd>
              </div>
              <div>
                <dt>{t("الجامعة", "University")}</dt>
                <dd>{form.universityName}</dd>
              </div>
              <div>
                <dt>{t("الكلية", "Faculty")}</dt>
                <dd>{form.faculty}</dd>
              </div>
              {form.department && (
                <div>
                  <dt>{t("القسم", "Department")}</dt>
                  <dd>{form.department}</dd>
                </div>
              )}
              <div>
                <dt>{t("السنة الدراسية", "Academic Year")}</dt>
                <dd>{labelForAcademicYear(form.academicYear, lang)}</dd>
              </div>
              {form.governorate && (
                <div>
                  <dt>{t("المحافظة", "Governorate")}</dt>
                  <dd>{form.governorate}</dd>
                </div>
              )}
            </dl>
          </div>

          <div className="recruit-review-block">
            <div className="recruit-review-head">
              <h3>{t("2. المجتمع الطلابي والوصول", "2. Community & Reach")}</h3>
              <button
                type="button"
                className="recruit-btn-subtle"
                onClick={() => setStep(2)}
              >
                {t("تعديل", "Edit")}
              </button>
            </div>
            <dl className="recruit-review-dl">
              <div>
                <dt>{t("أدمن/مشرف جروب طلابي", "Student Group Admin")}</dt>
                <dd>
                  {form.isGroupAdmin
                    ? `${form.groupName} (${form.groupPlatform} · ~${form.groupMemberCount})`
                    : t("لا", "No")}
                </dd>
              </div>
              <div>
                <dt>{t("نشاط طلابي", "Student Activity")}</dt>
                <dd>
                  {form.inStudentActivity
                    ? `${form.activityName} — ${form.activityRole}`
                    : t("لا", "No")}
                </dd>
              </div>
              <div>
                <dt>{t("مدى الوصول التقريبي", "Estimated Reach")}</dt>
                <dd>{labelForReach(form.estimatedReach, lang)}</dd>
              </div>
              <div>
                <dt>{t("خبرة تسويقية سابقة", "Previous Experience")}</dt>
                <dd>{form.hasExperience ? t("نعم", "Yes") : t("لا", "No")}</dd>
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <dt>{t("قنوات التسويق", "Marketing Channels")}</dt>
                <dd>
                  {form.marketingChannels
                    .map((c) => labelForChannel(c, lang))
                    .join(" · ")}
                </dd>
              </div>
            </dl>
          </div>

          <div className="recruit-review-block">
            <div className="recruit-review-head">
              <h3>
                {t(
                  "3. العقلية التسويقية والتفرغ",
                  "3. Marketing Mindset & Availability",
                )}
              </h3>
              <button
                type="button"
                className="recruit-btn-subtle"
                onClick={() => setStep(3)}
              >
                {t("تعديل", "Edit")}
              </button>
            </div>
            <dl className="recruit-review-dl">
              {MINDSET_QUESTIONS.map((q) => (
                <div key={q.key} style={{ gridColumn: "1 / -1" }}>
                  <dt>{q[lang]}</dt>
                  <dd style={{ fontWeight: 500, whiteSpace: "pre-wrap" }}>
                    {form.answers[q.key]}
                  </dd>
                </div>
              ))}
              <div>
                <dt>{t("الوقت الأسبوعي المتاح", "Weekly Availability")}</dt>
                <dd>{labelForAvailability(form.weeklyAvailability, lang)}</dd>
              </div>
            </dl>
          </div>

          {/* Required Agreements (never preselected) */}
          <div style={{ marginTop: 22 }}>
            <h3 style={{ margin: "0 0 8px", fontSize: 17 }}>
              {t("الإقرارات والموافقة", "Acknowledgments & Consent")}{" "}
              <span className="recruit-req">*</span>
            </h3>
            <p
              id="agreement-help"
              className="recruit-help"
              style={{ margin: "0 0 12px" }}
            >
              {t("يرجى قراءة ", "Please review our ")}
              <a
                href={academyOrigin + "/privacy"}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "var(--orange-text)", fontWeight: 800 }}
              >
                {t("سياسة الخصوصية", "Privacy Policy")}
              </a>
              {t(" و ", " and ")}
              <a
                href={academyOrigin + "/terms"}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "var(--orange-text)", fontWeight: 800 }}
              >
                {t("شروط برنامج السفراء", "Ambassador Program Terms")}
              </a>
              {t(" قبل التأكيد.", " before confirming.")}
            </p>

            <div className="recruit-agreements">
              {REQUIRED_AGREEMENTS.map((item) => {
                const errKey = `agreements.${item.key}`;
                return (
                  <div key={item.key}>
                    <label className="recruit-agreement-item">
                      <input
                        type="checkbox"
                        {...validation(errKey, "agreement-help")}
                        checked={form.agreements[item.key]}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            agreements: {
                              ...p.agreements,
                              [item.key]: e.target.checked,
                            },
                          }))
                        }
                      />
                      <span>{item[lang]}</span>
                    </label>
                    {fieldErrors[errKey] && (
                      <span
                        className="recruit-field-error"
                        id={"error-" + errKey}
                      >
                        {fieldErrors[errKey]}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Navigation Footer */}
      <div className="recruit-form-nav">
        {step > 1 ? (
          <button
            type="button"
            className="recruit-btn-outline"
            disabled={submitting}
            onClick={handlePrev}
          >
            {t("السابق", "Previous")}
          </button>
        ) : (
          <Link
            className="recruit-btn-outline"
            href={withLang(basePath || "/", lang)}
          >
            {t("العودة للبرنامج", "Back to Program")}
          </Link>
        )}

        {step < 4 ? (
          <button type="button" className="recruit-btn" onClick={handleNext}>
            {t("التالي", "Next")}
          </button>
        ) : (
          <button
            type="button"
            className="recruit-btn"
            disabled={submitting}
            onClick={handleSubmit}
          >
            {submitting
              ? t("جارٍ إرسال الطلب…", "Submitting Application…")
              : t("إرسال الطلب النهائي", "Submit Application")}
          </button>
        )}
      </div>
    </section>
  );
}
