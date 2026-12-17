import { DetailValues } from "../detail-values";
import ProfilePanel from "./profile-panel";
import { statuses } from "./bio";
import Link from "next/link";
import { markRole, transaction } from "../performance";
import { getClient } from "@/db";
import { report } from "./reports";
import { allowed, reportOptions } from "./report-options";
import { ReportTable, Comparison } from "./report-table";

import type { Actor } from "./service";
import {
  Action,
  Lessons,
  PromoFields,
  PriceShortcut,
  OperationNotice,
  type Lesson,
} from "./actions";
import { amount, Metrics, language, translate, type Query } from "../campus/ui";
import { ProgramError } from "../campus/rules";
import "./portal.css";

type TabDef = [string, string, string];
type TabGroup = {
  id: string;
  ar: string;
  en: string;
  tabs: TabDef[];
};

const adminGroups: TabGroup[] = [
  {
    id: "supervision",
    ar: "الإشراف والمحاضرون",
    en: "Supervision & Instructors",
    tabs: [
      ["overview", "نظرة عامة", "Overview"],
      ["people", "المحاضرون", "Instructors"],
      ["requests", "الموافقات", "Approvals"],
      ["courses", "الكورسات", "Courses"],
      ["legacy", "تعيين الملكية", "Legacy mapping"],
    ],
  },
  {
    id: "sales",
    ar: "المبيعات والطلاب",
    en: "Sales & Students",
    tabs: [
      ["sales", "المبيعات", "Sales"],
      ["students", "الطلاب", "Students"],
      ["promos", "الخصومات", "Promos"],
      ["attribution", "أداء الأكواد والسفراء", "Attribution"],
    ],
  },
  {
    id: "finance",
    ar: "المالية والتسويات",
    en: "Finance & Settlements",
    tabs: [
      ["cash", "حركة التحصيل والاسترداد", "Cash movements"],
      ["reconcile", "مطابقة الإيصالات", "Reconciliation"],
      ["fees", "رسوم الدفع", "Fees"],
      ["expenses", "المصروفات", "Expenses"],
      ["closing", "الإقفال الشهري", "Settlement"],
    ],
  },
  {
    id: "wallets",
    ar: "المحافظ والرقابة",
    en: "Wallets & Compliance",
    tabs: [
      ["lines", "المستحقات والخصومات", "Statements"],
      ["wallet", "المحفظة", "Wallet"],
      ["payouts", "التحويلات", "Payouts"],
      ["terms", "الاتفاقات", "Agreements"],
      ["audit", "السجل", "Audit"],
    ],
  },
];

const instructorGroups: TabGroup[] = [
  {
    id: "studio",
    ar: "الأداء والكورسات",
    en: "Overview & Courses",
    tabs: [
      ["overview", "نظرة عامة", "Overview"],
      ["public", "الملف الشخصي العام", "Public Profile"],
      ["courses", "الكورسات", "Courses"],
      ["requests", "الموافقات", "Approvals"],
      ["students", "الطلاب", "Students"],
    ],
  },
  {
    id: "commerce",
    ar: "المبيعات والخصومات",
    en: "Sales & Promos",
    tabs: [
      ["sales", "المبيعات", "Sales"],
      ["cash", "حركة التحصيل والاسترداد", "Cash movements"],
      ["promos", "الخصومات", "Promos"],
      ["attribution", "أداء الأكواد والسفراء", "Attribution"],
    ],
  },
  {
    id: "earnings",
    ar: "المستحقات والاتفاقات",
    en: "Earnings & Terms",
    tabs: [
      ["lines", "المستحقات والخصومات", "Statements"],
      ["wallet", "المحفظة", "Wallet"],
      ["payouts", "التحويلات", "Payouts"],
      ["terms", "الاتفاقات", "Agreements"],
    ],
  },
];

const tabDescriptions: Record<string, [string, string]> = {
  overview: [
    "ملخص الأداء وصافي التحصيل والأرباح عبر المحاضرين والكورسات.",
    "Summary of collections, net revenue, and profit.",
  ],
  people: [
    "دعوة المحاضرين الجدد، ضبط صلاحيات التعديل، إدارة الحالة، وتحديث الاتفاقات.",
    "Invite instructors, manage status, permissions, and commercial terms.",
  ],
  requests: [
    "مراجعة طلبات نشر الكورسات، تعديل الأسعار، وأكواد الخصم قبل التنفيذ.",
    "Review pending course content, pricing, and promo code requests.",
  ],
  courses: [
    "متابعة كورسات المحاضرين والتحكم في إتاحتها للبيع.",
    "Track instructor courses and control sales availability.",
  ],
  legacy: [
    "ربط الكورسات القائمة سابقًا بملفات المحاضرين الجدد دون أثر رجعي.",
    "Map legacy academy courses to instructor accounts cleanly.",
  ],
  sales: [
    "سجل المبيعات المؤكدة والخصومات والاستردادات التراكمية.",
    "Confirmed sales, promo discounts, and cumulative refunds.",
  ],
  students: [
    "الطلاب المشتركون وتقدّمهم الفعلي في كورسات المحاضرين.",
    "Enrolled students and course progress metrics.",
  ],
  promos: [
    "متابعة وتفعيل أو إيقاف أكواد الخصم الخاصة بالكورسات.",
    "Monitor and toggle course-specific promotional codes.",
  ],
  attribution: [
    "مقارنة أداء أكواد المحاضرين وإحالات السفراء الجامعيين.",
    "Compare direct promo codes and campus ambassador referrals.",
  ],
  cash: [
    "حركة النقد والتحصيل والاسترداد وفق شهر العملية بتوقيت القاهرة.",
    "Cash inflows and refunds grouped by Cairo event month.",
  ],
  reconcile: [
    "مطابقة الإيصالات مع المبيعات المسجلة وكشف أي فروقات.",
    "Reconcile payment receipts against confirmed sales.",
  ],
  fees: [
    "توثيق رسوم بوابات الدفع الفعلية أو رد الرسوم لكل طلب.",
    "Record verified payment fees or fee reversals per order.",
  ],
  expenses: [
    "إضافة المصروفات التشغيلية والتسويقية واعتمادها أو عكسها قبل الإقفال.",
    "Create, approve, void, or reverse operational and course costs.",
  ],
  closing: [
    "معاينة كشوف التسوية الشهرية وتثبيت إقفال الشهر المالي.",
    "Preview monthly instructor settlements and lock the closing period.",
  ],
  lines: [
    "تفاصيل توزيع المستحقات والعمولات والتكاليف على مستوى كل عملية.",
    "Line-level breakdown of earnings, commissions, and cost allocations.",
  ],
  wallet: [
    "أرصدة المحافظ: المستحق النهائي، المحجوز، المدفوع، والمتاح.",
    "Wallet balances across finalized, reserved, paid, and remaining amounts.",
  ],
  payouts: [
    "حجز دفعات التحويل للمحاضرين وتوثيق نتيجة السداد والمرجع.",
    "Reserve payout batches and record external transfer outcomes.",
  ],
  terms: [
    "سجل الاتفاقات التجارية المعتمدة وسقوف التكاليف المباشرة.",
    "Active commercial agreements and direct cost caps.",
  ],
  audit: [
    "سجل الرقابة والتدقيق لكل الإجراءات المالية والإدارية.",
    "Immutable audit log of all financial and administrative actions.",
  ],
};

function statusTone(val: string): string {
  const v = val.toLowerCase();
  if (["approved", "active", "paid", "confirmed", "published"].includes(v))
    return "is-good";
  if (["pending", "draft", "changes", "reserved", "processing"].includes(v))
    return "is-warn";
  if (
    [
      "rejected",
      "suspended",
      "deactivated",
      "failed",
      "reversed",
      "cancelled",
    ].includes(v)
  )
    return "is-bad";
  return "";
}
const labels: Record<string, string> = {
  current_price: "السعر الحالي",
  current_version: "الإصدار الحالي",
  id: "الرقم",
  instructor_name: "اسم المحاضر",
  lessons: "المحاضرات",
  module: "الوحدة",
  minutes: "الدقائق",
  video: "الفيديو",
  attachment: "المرفق",
  text: "المحتوى",
  fixed: "خصم ثابت",
  tag: "المادة",
  requirements: "المتطلبات",
  thumbnail: "الغلاف",
  updated: "آخر تحديث",
  payment: "الدفع",
  approver: "المعتمد",
  creator: "المنشئ",
  void: "ملغى",
  reversed_at: "وقت العكس",
  entity: "السجل",
  gross: "السعر الأصلي",
  discount: "الخصومات",
  due: "المحصّل",
  refunded: "المرتجع",
  net: "الصافي",
  fees: "رسوم الدفع",
  ambassador: "عمولة السفير",
  orders: "الطلبات",
  students: "طلاب دفعوا",
  missing: "رسوم غير موثقة",
  uses: "استخدام الكود",
  published: "متاح للبيع",
  pending: "قيد المراجعة",
  finalized: "المستحق النهائي",
  paid: "المدفوع",
  reserved: "المحجوز",
  balance: "الرصيد بعد الحجز",
  costs: "مصروفات معتمدة",
  commission: "عمولة المنصة",
  expenses: "التكاليف الموزعة",
  earnings: "أرباح المحاضر",
  profit: "ربح المنصة قبل الضريبة",
  overhead: "على المنصة",
  loss: "عجز",
  active: "محاضرون نشطون",
  publication: "الملف العام",
  teacher: "المحاضر",
  course: "الكورس",
  price: "السعر",
  rate: "عمولة المنصة %",
  period: "الشهر",
  status: "الحالة",
  title: "العنوان",
  selling: "معروض",
  name: "الاسم",
  email: "البريد",
  amount: "المبلغ",
  reference: "المرجع",
  created: "التاريخ",
  receipt: "الطلب",
  estimate: "تقديري",
  verified: "التأكيد",
  promo_code: "الكود",
  feedback: "الرد",
  reason: "السبب",
  proposal: "المقترح",
  previous: "الحالي عند التقديم",
  destination: "آخر ٤ أرقام",
  budget: "السقف",
  notice: "الاتفاق",
  starts: "بداية",
  shared: "مصاريف مشتركة",
  version: "الإصدار",
  description: "الوصف",
  progress: "التقدم %",
  terms: "الاتفاق",
  kind: "النوع",
  cash: "صافي التحصيل",
  allocations: "توزيع التكاليف",
  subsidy: "تعديل الخصم",
  referral_shift: "تعديل الإحالة",
  code: "الكود",
  category: "الفئة",
  scope: "النطاق",
  enrollment: "رقم الاشتراك",
  action: "الإجراء",
  actor: "المنفذ",
  detail: "التفاصيل",
  courses: "الكورسات",
  promo_discount: "خصم الكود",
  reconciliation: "المطابقة",
  settled_cash: "تحصيل مسوّى",
  original_commission: "عمولة السفير الأصلية",
  referral: "تمويل الإحالة",
  funding: "تمويل الخصم",
  retained: "مبيعات بعد الاسترداد",
  referral_rate: "نسبة الإحالة",
  rate_discount: "نسبة الخصم",
  fixed_discount: "خصم ثابت",
  personal: "حد الطالب",
  minimum: "الحد الأدنى",
  cap: "حد الاستخدام",
  enabled: "مفعّل",
  can_edit: "تعديل المحتوى",
  ambassador_id: "رقم السفير",
  agreement: "الاتفاق المقبول",
  accepted: "وقت القبول",
  latest: "آخر تحويل",
  ends: "النهاية",
  reviewed: "المراجعة",
  enrolled_at: "تاريخ الاشتراك",
};
const moneyKeys =
  "current_price gross discount due refunded net fees ambassador finalized paid reserved balance commission expenses earnings profit overhead loss price amount estimate budget cash subsidy referral_shift fixed_discount minimum promo_discount original_commission settled_cash costs".split(
    " ",
  );
function input(
  name: string,
  label: string,
  value: unknown = "",
  type = "text",
  required = true,
) {
  return (
    <label>
      {label}
      <input
        name={name}
        type={type}
        required={required}
        defaultValue={String(value ?? "")}
      />
    </label>
  );
}
type Row = Record<string, unknown>;
const statusOptions: Record<string, string> = {
  people: "active invited suspended deactivated",
  requests: "pending changes rejected approved draft",
  students: "active completed suspended cancelled",
  sales: "confirmed partial refunded",
  payouts: "reserved paid failed reversed cancelled",
  expenses: "draft",
  reconcile:
    "missing_fee refund_mismatch referral_mismatch open adjustment balanced",
};
function word(k: string, en: boolean) {
  const ar: Record<string, string> = {
    active: "نشط",
    approved: "معتمد",
    invited: "مدعو",
    deactivated: "ملغى",
    suspended: "موقوف",
    changes: "طلب تعديلات",
    rejected: "مرفوض",
    pending: "قيد المراجعة",
    draft: "مسودة",
    reserved: "محجوز",
    paid: "تم التحويل",
    failed: "فشل",
    reversed: "معكوس",
    cancelled: "ملغى",
    content: "محتوى",
    price: "سعر",
    promo: "خصم",
    edit: "تحرير",
    read: "قراءة فقط",
    platform: "المنصة",
    teacher: "المحاضر",
    shared: "مشترك",
    yes: "نعم",
    no: "لا",
    global: "عام",
    course: "كورس",
    charge: "رسوم",
    reverse: "رد الرسوم",
    marketing: "تسويق",
    hosting: "استضافة",
    video: "فيديو",
    support: "دعم",
    tools: "أدوات",
    maintenance: "صيانة",
    admin: "إدارة",
    domain: "نطاق",
    partial: "مرتجع جزئي",
    refunded: "مسترد",
    confirmed: "مؤكد",
    completed: "مكتمل",
    revoked: "ملغى",
    expired: "منتهي",
    missing_fee: "رسوم غير موثقة",
    refund_mismatch: "فرق استرداد",
    referral_mismatch: "فرق إحالة",
    open: "مفتوح",
    adjustment: "تسوية مطلوبة",
    balanced: "مطابق",
  };
  return en ? k.replaceAll("_", " ") : (ar[k] ?? k);
}
function select(
  name: string,
  label: string,
  values: string,
  initial = "",
  en = false,
) {
  return (
    <label>
      {label}
      <select name={name} required defaultValue={initial}>
        <option value="" disabled>
          {en ? "Choose…" : "اختر…"}
        </option>
        {values.split(" ").map((v) => (
          <option key={v} value={v}>
            {word(v, en)}
          </option>
        ))}
      </select>
    </label>
  );
}
function fields(en: boolean) {
  const t = translate(en ? "en" : "ar");
  return {
    reason: input(
      "reason",
      t("السبب أو مرجع القرار", "Reason or decision reference"),
    ),
    reference: input("reference", t("المرجع الموثّق", "Documented reference")),
    sum: (
      <label>
        {t("المبلغ بالجنيه", "Amount in EGP")}
        <input name="amount" inputMode="decimal" required />
      </label>
    ),
    month: input("period", t("شهر الخدمة", "Service month"), "", "month"),
    confirm: t(
      "راجع التفاصيل قبل تسجيل العملية.",
      "Check the details before recording this action.",
    ),
    terms: (r?: Row) => (
      <>
        {input(
          "rate",
          t("عمولة المنصة %", "Platform commission %"),
          r ? Number(r.rate) / 100 : 15,
        )}
        {select(
          "policy",
          t("تمويل التشغيل", "Operating costs"),
          "shared platform",
          r?.shared === false ? "platform" : "shared",
          en,
        )}
        {select(
          "referral",
          t("تمويل عمولة السفير", "Ambassador funding"),
          "shared platform teacher",
          String(r?.referral ?? "shared"),
          en,
        )}
        {input(
          "budget",
          t(
            "سقف التكاليف المباشرة شهريًا بالجنيه",
            "Monthly direct cost cap in EGP",
          ),
          Number(r?.budget ?? 0) / 100,
        )}
        {input(
          "notice",
          t("نص الاتفاق ومرجع الإخطار", "Agreement and notice reference"),
        )}
      </>
    ),
  };
}
function rowActions(tab: string, r: Row, en: boolean) {
  const t = translate(en ? "en" : "ar"),
    { terms, reason, sum, confirm } = fields(en);
  const name = String(r.name || r.title || r.description || r.code || "");
  const props = {
    en,
    admin: true,
    context: name + " · #" + (r.id ?? r.course ?? r.teacher ?? r.code),
    hidden: { id: r.id },
    confirm,
  };
  switch (tab) {
    case "people":
      return (
        <div className="record-actions">
          {!r.accepted && r.status === "invited" && (
            <Action
              {...props}
              title={t("تجديد الدعوة", "Resend invitation")}
              action="resend"
              confirm={t(
                "سيُلغى الرابط السابق وتُرسل دعوة جديدة لمدة ٧٢ ساعة.",
                "Replace the old invitation with a new 72-hour link?",
              )}
            />
          )}
          {(!!r.accepted || r.status !== "deactivated") && (
            <Action
              {...props}
              title={t("تغيير الحالة", "Change status")}
              action="status"
              context={props.context + " · " + word(String(r.status), en)}
              confirm={t(
                "الإيقاف يوقف بيع جميع الكورسات. إعادة التفعيل تتطلب إعادة العرض يدويًا.",
                "Suspension stops sales. Courses must be relisted manually.",
              )}
            >
              {select(
                "status",
                t("الحالة الجديدة", "New status"),
                (r.accepted ? "suspended active deactivated" : "deactivated")
                  .split(" ")
                  .filter((v) => v !== r.status)
                  .join(" "),
                "",
                en,
              )}
              {reason}
            </Action>
          )}
          <Action
            {...props}
            action="edit"
            title={t("الاسم والصلاحيات", "Name and permissions")}
          >
            {input("name", t("الاسم", "Name"), name)}
            {select(
              "permission",
              t("الصلاحية", "Permission"),
              "edit read",
              r.can_edit ? "edit" : "read",
              en,
            )}
          </Action>
          {!!r.accepted && (
            <Action
              {...props}
              action="terms"
              title={t("تحديث الاتفاق", "Update agreement")}
              context={
                props.context +
                " · " +
                t("الحالي", "Current") +
                " " +
                Number(r.rate) / 100 +
                "% · " +
                amount(Number(r.budget), en ? "en" : "ar") +
                " · " +
                word(r.shared ? "shared" : "platform", en) +
                " · " +
                word(String(r.referral), en)
              }
              confirm={t(
                "يبدأ الاتفاق فور الحفظ وتبقى الطلبات السابقة بشروطها الأصلية.",
                "Effective immediately. Existing orders keep their terms.",
              )}
            >
              {terms(r)}
            </Action>
          )}
        </div>
      );
    case "expenses": {
      if (r.void || r.reversed_at) return null;
      const context =
        props.context +
        " · " +
        r.period +
        " · " +
        amount(Number(r.amount), en ? "en" : "ar");
      return (
        <div className="record-actions">
          {r.approver ? (
            <Action
              {...props}
              context={context}
              title={t("عكس مصروف معتمد قبل الإقفال", "Reverse before close")}
              action="reverseCost"
            >
              {reason}
            </Action>
          ) : (
            <>
              <Action
                {...props}
                context={context}
                title={t("اعتماد المصروف", "Approve expense")}
                action="approveCost"
              />
              <Action
                {...props}
                context={context}
                title={t("إلغاء المسودة", "Void draft")}
                action="voidCost"
              />
            </>
          )}
        </div>
      );
    }
    case "wallet":
      return Number(r.balance) > 0 && r.destination ? (
        <Action
          {...props}
          action="reserve"
          title={t("حجز دفعة", "Reserve payout")}
          hidden={{ teacher: r.teacher, period: r.period }}
          context={props.context + " · " + r.period + " · ••••" + r.destination}
          balance={Number(r.balance)}
        >
          {sum}
        </Action>
      ) : null;
    case "payouts":
      return ["reserved", "paid"].includes(String(r.status)) ? (
        <Action
          {...props}
          action="transfer"
          title={t("تسجيل نتيجة التحويل", "Record payout result")}
          context={
            props.context +
            " · " +
            r.period +
            " · " +
            r.destination +
            " · " +
            amount(Number(r.amount), en ? "en" : "ar")
          }
          confirm={t(
            "تحقّق من الإثبات. هذا الإجراء يسجل النتيجة فقط.",
            "Check proof. This records the result only.",
          )}
        >
          {select(
            "status",
            t("النتيجة", "Result"),
            r.status === "paid" ? "reversed" : "paid failed cancelled",
            "",
            en,
          )}
          {input(
            "reference",
            t("مرجع التحويل عند الدفع", "Payment reference if paid"),
            "",
            "text",
            false,
          )}
          {reason}
        </Action>
      ) : null;
    case "promos":
      return (
        <Action
          {...props}
          action="promoStatus"
          hidden={{ code: r.code, enabled: r.enabled ? "no" : "yes" }}
          title={
            r.enabled
              ? t("إيقاف الكود", "Disable code")
              : t("تفعيل الكود", "Enable code")
          }
        />
      );
    case "legacy":
      return (
        <Action
          {...props}
          action="map"
          title={t("ربط كورس قديم", "Assign course")}
          confirm={t(
            "تحقق من الملكية والسعر. تنتهي صلاحية المحاضر الإداري القديم دون أثر مالي رجعي.",
            "Verify ownership and pricing. Legacy access ends without retroactive earnings.",
          )}
        >
          {input("teacher", t("رقم المحاضر", "Instructor ID"), "", "number")}
          {reason}
        </Action>
      );
  }
  return null;
}
function controls(tab: string, me: Row | null | undefined, en: boolean) {
  const { month, reference, sum, confirm, terms } = fields(en),
    t = translate(en ? "en" : "ar");
  switch (tab) {
    case "people":
      return (
        <Action
          admin
          en={en}
          action="invite"
          title={t("دعوة محاضر لمدة ٧٢ ساعة", "Invite instructor for 72 hours")}
          confirm={t(
            "إرسال دعوة التدريس إلى البريد المسجل؟",
            "Send this invitation?",
          )}
        >
          {input("name", t("الاسم", "Name"))}
          {input("email", t("البريد", "Email"), "", "email")}
          {terms()}
        </Action>
      );
    case "fees":
      return (
        <Action
          admin
          en={en}
          action="fee"
          title={t("توثيق رسوم فعلية أو رد رسوم", "Record a fee or reversal")}
          confirm={confirm}
        >
          {input("id", t("رقم الطلب", "Receipt ID"))}
          {select(
            "direction",
            t("الاتجاه", "Direction"),
            "charge reverse",
            "",
            en,
          )}
          {sum}
          {reference}
        </Action>
      );
    case "expenses":
      return (
        <Action
          admin
          en={en}
          action="expense"
          title={t("مصروف جديد", "New expense")}
          confirm={confirm}
        >
          {month}
          {select(
            "category",
            t("الفئة", "Category"),
            "hosting video support tools marketing maintenance admin domain",
            "",
            en,
          )}
          {input(
            "description",
            t("التفاصيل ومرجع الموافقة", "Description and approval"),
          )}
          {sum}
          {reference}
          {input("paid", t("تاريخ السداد", "Payment date"), "", "date")}
          {select(
            "scope",
            t("نطاق التوزيع", "Allocation scope"),
            "platform global teacher course",
            "",
            en,
          )}
          {input(
            "target",
            t(
              "رقم المحاضر أو الكورس للتكلفة المباشرة",
              "Instructor or course ID for direct costs",
            ),
            "",
            "number",
            false,
          )}
        </Action>
      );
    case "closing":
      return (
        <Action
          admin
          en={en}
          action="preview"
          title={t("معاينة تسوية كل المحاضرين", "Preview all settlements")}
          open
        >
          {month}
        </Action>
      );
    case "payouts":
      return (
        <Link href={"/control/teaching?tab=wallet&lang=" + (en ? "en" : "ar")}>
          {t("احجز دفعة من رصيد المحاضر", "Reserve from instructor wallet")}
        </Link>
      );
    case "terms":
      return me ? (
        <>
          <p>
            {String(me.name)} · ••••{String(me.destination || "—")}
          </p>
          <Action
            en={en}
            action="profile"
            title={t("بيانات المحاضر", "Instructor details")}
            confirm={confirm}
          >
            {input("name", t("الاسم", "Name"), me.name)}
            {input("bio", t("نبذة", "Bio"), me.bio, "text", false)}
            {input(
              "destination",
              t(
                "آخر ٤ أرقام من وجهة التحويل",
                "Last four digits of destination",
              ),
              me.destination,
            )}
          </Action>
          <Link href="/account">{t("أمان الحساب", "Account security")}</Link>
        </>
      ) : null;
  }
  return null;
}
function editor(
  r: Row = {},
  lessons: Lesson[] = [],
  en = false,
  draftOwner?: number,
) {
  const hidden = { course: r.course || "", version: r.version || 0 },
    t = translate(en ? "en" : "ar");
  const published = Number(r.version) > 0;
  return (
    <>
      <Action
        draftOwner={draftOwner}
        en={en}
        title={
          r.course
            ? t("تقديم تعديل محتوى", "Submit content changes")
            : t("تقديم كورس جديد", "Submit new course")
        }
        action="submit"
        hidden={{ ...hidden, kind: "content" }}
      >
        <p>
          {t(
            "الحفظ على المنصة يتطلب وصفًا ودرسًا بمحتوى وسببًا. يمكنك حفظ العمل الناقص مؤقتًا في هذا التبويب.",
            "Server drafts require a description, lesson content and reason. Save partial work in this tab.",
          )}
        </p>
        {input("title", t("عنوان الكورس", "Course title"), r.title)}
        {input(
          "tag",
          t("الجامعة أو المادة", "University or subject"),
          r.tag,
          "text",
          false,
        )}
        <label>
          {t("الوصف", "Description")}
          <textarea
            name="description"
            required
            defaultValue={String(r.description || "")}
          />
        </label>
        {input(
          "thumbnail",
          t("صورة الغلاف HTTPS", "Cover URL (HTTPS)"),
          r.thumbnail,
          "url",
          false,
        )}
        {input(
          "requirements",
          t("المتطلبات", "Requirements"),
          r.requirements,
          "text",
          false,
        )}
        <label>
          {t("السعر بالجنيه", "Price in EGP")}
          <input
            name="price"
            required
            inputMode="decimal"
            readOnly={published}
            defaultValue={Number(r.price ?? 0) / 100}
          />
        </label>
        {published && (
          <p>
            {t(
              "لتعديل السعر، افتح طلب تغيير السعر من إجراءات الكورس.",
              "Use the separate price change request below.",
            )}{" "}
            <PriceShortcut en={en} />
          </p>
        )}
        <Lessons initial={lessons} en={en} />
        {fields(en).reason}
      </Action>
      {published && commercial(r, false, en)}
    </>
  );
}
function commercial(r: Row, admin: boolean, en: boolean, kind = "") {
  const hidden = { course: r.course, version: r.current_version ?? r.version },
    t = translate(en ? "en" : "ar");
  return (
    <>
      {kind !== "promo" && (
        <Action
          en={en}
          action="submit"
          admin={admin}
          open={kind === "price"}
          title={
            kind
              ? t("تعديل طلب السعر", "Revise price request")
              : t("طلب تغيير السعر", "Request price change")
          }
          hidden={{ ...hidden, kind: "price" }}
        >
          {input(
            "price",
            t("السعر المقترح بالجنيه", "Proposed price in EGP"),
            kind ? Number(r.price) / 100 : "",
          )}
          {fields(en).reason}
        </Action>
      )}
      {kind !== "price" && (
        <Action
          en={en}
          action="submit"
          admin={admin}
          open={kind === "promo"}
          title={
            kind
              ? t("تعديل طلب الخصم", "Revise promo request")
              : t("طلب كود خصم", "Request promo code")
          }
          hidden={{ ...hidden, kind: "promo" }}
        >
          <PromoFields en={en} initial={kind ? r : {}} />
          {input(
            "minimum",
            t("أقل قيمة للطلب بالجنيه", "Minimum order in EGP"),
            Number(r.minimum ?? 0) / 100,
          )}
          {input(
            "personal",
            t("حد الاستخدام للطالب", "Limit per student"),
            r.personal ?? 1,
          )}
          {input("cap", t("الحد الأقصى للاستخدام", "Overall use limit"), r.cap)}
          {input(
            "ends",
            t("ينتهي في بداية يوم", "Expires at start of day"),
            r.ends,
            "date",
          )}
          {select(
            "funding",
            t("تمويل الخصم", "Discount funding"),
            "shared platform teacher",
            String(r.funding || ""),
            en,
          )}
          {fields(en).reason}
        </Action>
      )}
    </>
  );
}
export default async function Portal({ actor, q }: { actor: Actor; q: Query }) {
  const admin = !!actor.admin,
    l = language(q),
    t = translate(l),
    groups = admin ? adminGroups : instructorGroups,
    tabs = groups.flatMap((g) => g.tabs);
  if (!admin && q.tab === "public")
    return <ProfilePanel actor={actor} en={l === "en"} page={q.page} />;
  const currentTabDef = tabs.find((x) => x[0] === q.tab) ?? tabs[0];
  const tab = currentTabDef[0];
  const activeGroup =
    groups.find((g) => g.tabs.some((x) => x[0] === tab)) ?? groups[0];
  const supported = allowed(tab, admin);
  const filters = reportOptions(tab, admin, q);
  const path = admin ? "/control/teaching" : "/instructor";
  const href = (key: string, params: Row = {}) =>
    path +
    "?" +
    new URLSearchParams({
      tab: key,
      ...reportOptions(key, admin, {
        ...(key === tab
          ? filters
          : {
              teacher: filters.teacher,
              course: filters.course,
              period: filters.period,
              lang: l,
            }),
        ...params,
      }),
    });
  const page = Number(filters.page) || 1;
  const title = (key: string) =>
    t(labels[key] || key, key.replaceAll("_", " "));
  const en = l === "en";
  const display = (key: string, value: unknown): string => {
    if (value == null)
      return key === "fees" ? t("بانتظار التوثيق", "Unverified") : "—";
    if (
      typeof value === "string" &&
      [
        "kind",
        "status",
        "funding",
        "scope",
        "category",
        "referral",
        "reconciliation",
      ].includes(key)
    )
      return word(value, en);
    if (value instanceof Date)
      return value.toLocaleString(l === "ar" ? "ar-EG" : "en-GB", {
        timeZone: "Africa/Cairo",
      });
    if (typeof value === "boolean")
      return value ? t("نعم", "Yes") : t("لا", "No");
    if (typeof value === "object") return "—";
    if (moneyKeys.includes(key) && Number.isFinite(Number(value)))
      return amount(Number(value), l);
    if (["rate", "referral_rate", "rate_discount"].includes(key))
      return Number(value) / 100 + "%";
    return String(value);
  };
  let data;
  try {
    markRole(admin ? "admin" : "instructor");
    data = await transaction((acquired) => getClient().begin((tx) => {
      acquired();
      return report(tx, actor, { ...filters, tab });
    }));
  } catch (e) {
    if (
      !admin &&
      e instanceof ProgramError &&
      e.message === "عضوية التدريس غير نشطة"
    )
      return (
        <section className="campus-admin campus-panel">
          <h1>{t("مساحة المحاضر", "Instructor studio")}</h1>
          <p>
            {t(
              "افتح رابط الدعوة المرسل إلى بريدك الإلكتروني لتفعيل حساب المحاضر.",
              "Open the invitation in your email to activate your instructor account.",
            )}
          </p>
          <Link href="/signin?next=/instructor">
            {t(
              "تسجيل الدخول بحساب محاضر آخر",
              "Sign in with another instructor account",
            )}
          </Link>
        </section>
      );
    return (
      <section role="alert" className="campus-error">
        {e instanceof ProgramError
          ? e.message
          : t("تعذر تحميل البيانات", "Unable to load data")}{" "}
        · <Link href={href(tab)}>{t("إعادة المحاولة", "Retry")}</Link>
      </section>
    );
  }
  const rows: Row[] = data.rows;
  const personReturn = new URLSearchParams({ ...filters, lang: l }).toString();
  const edit = rows[0];
  const render = (key: string, r: Row) => {
    if (key === "publication") {
      const v = r[key] as {
        status: string;
        live: boolean;
        featured: boolean;
        priority: number;
        completion: number;
        updated?: Date;
      };
      return (
        <Link
          prefetch={false}
          href={`/control/teaching/${r.id}?${personReturn}&tab=public`}
        >
          {statuses[v.status]?.[l === "en" ? 1 : 0]} · {v.completion}%<br />
          {v.live ? t("منشور", "Live") : t("خاص", "Private")}{" "}
          {v.featured ? "★" : ""} · #{v.priority}
          {v.updated && (
            <>
              <br />
              {new Date(v.updated).toLocaleDateString(
                l === "ar" ? "ar-EG" : "en-GB",
              )}
            </>
          )}
        </Link>
      );
    }
    if (tab === "students" && key === "progress")
      return (
        <>
          <progress
            max={100}
            value={Number(r.progress)}
            aria-label={t("التقدم", "Progress")}
          />{" "}
          {String(r.progress)}%
        </>
      );
    if (key === "enabled" && tab === "promos") {
      const eligible =
        r.enabled &&
        (!r.ends || new Date(String(r.ends)) > new Date()) &&
        (!r.starts || new Date(String(r.starts)) <= new Date());
      return eligible
        ? t("مفعّل ضمن الفترة", "Enabled in date range")
        : t("متوقف أو خارج الفترة", "Disabled or outside dates");
    }
    if (key === "paid" && tab === "expenses") return String(r.paid ?? "—");
    const value = display(key, r[key]);
    if (r[key] != null && (key === "course" || (key === "teacher" && admin)))
      return (
        <Link
          prefetch={false}
          href={href(key === "course" ? "courses" : "sales", {
            [key]: value,
            search: "",
            page: "1",
          })}
        >
          {value}
        </Link>
      );
    if (key === "status" && typeof r[key] === "string") {
      return (
        <span className={`teaching-badge ${statusTone(String(r[key]))}`}>
          {value}
        </span>
      );
    }
    if (
      value.length > 90 ||
      (typeof r[key] === "object" && r[key] && !(r[key] instanceof Date))
    )
      return (
        <details>
          <summary>{title(key)}</summary>
          {typeof r[key] === "object" && !(r[key] instanceof Date) ? (
            <DetailValues value={r[key]} en={en} />
          ) : (
            <p dir="auto">{value}</p>
          )}
        </details>
      );
    return value;
  };
  const { confirm } = fields(en);
  const actions = (r: Row, expanded = false) => {
    if (tab === "people" && expanded) return rowActions(tab, r, en);
    if (tab === "people")
      return (
        <Link
          href={`/control/teaching/${r.id}?${personReturn}`}
          prefetch={false}
        >
          {t("ملف المحاضر", "Instructor profile")}
        </Link>
      );
    if (tab === "courses")
      return (
        <>
          <Link href={href("courses", { course: String(r.course), page: "1" })}>
            {admin ? t("تفاصيل", "Details") : t("إدارة", "Manage")}
          </Link>
          {admin && Number(r.version) > 0 && (
            <Action
              admin
              en={en}
              action="visibility"
              title={
                r.selling
                  ? t("إيقاف البيع", "Pause sales")
                  : t("إعادة العرض", "Resume sales")
              }
              context={String(r.title)}
              hidden={{ id: r.course, selling: r.selling ? "no" : "yes" }}
              confirm={confirm}
            >
              {fields(en).reason}
            </Action>
          )}
        </>
      );
    if (tab === "requests") {
      const comparison = (
        <Comparison row={r} en={en} display={display} title={title} />
      );
      if (admin && r.status === "pending")
        return (
          <>
            {comparison}
            <Action
              en={en}
              open
              context={String(r.title) + " · #" + r.id}
              admin
              action="review"
              title={t("مراجعة", "Review")}
              hidden={{ id: r.id }}
              confirm={t(
                "الموافقة تنفذ التغيير فورًا، بما في ذلك نشر المحتوى أو السعر أو تمويل الخصم. متابعة؟",
                "Approval takes effect immediately, including publication, pricing or discount funding. Continue?",
              )}
            >
              {select(
                "status",
                t("القرار", "Decision"),
                "changes rejected approved",
                "",
                en,
              )}
              {input("feedback", t("الملاحظات", "Feedback"))}
            </Action>
          </>
        );
      if (!admin) {
        const proposal = r.proposal as Row;
        return (
          <>
            {comparison}
            {r.kind !== "content" &&
              ["changes", "rejected"].includes(String(r.status)) && (
                <>
                  <p>
                    {t(
                      "تعديل الطلب ينشئ طلبًا جديدًا ويحتفظ بالسابق في السجل.",
                      "Resubmission creates a new request and preserves this record.",
                    )}
                  </p>
                  {commercial(
                    {
                      ...proposal,
                      course: r.course,
                      version: r.current_version,
                    },
                    false,
                    en,
                    String(r.kind),
                  )}
                </>
              )}
            {["draft", "pending"].includes(String(r.status)) && (
              <Action
                action="cancel"
                en={en}
                title={t("سحب", "Withdraw request")}
                hidden={{ id: r.id }}
                confirm={confirm}
              />
            )}
            {r.kind === "content" &&
              ["draft", "changes", "rejected"].includes(String(r.status)) &&
              editor(
                {
                  ...proposal,
                  course: r.course,
                  version: r.current_version,
                  price:
                    Number(r.current_version) > 0
                      ? r.current_price
                      : proposal.price,
                },
                proposal.lessons as Lesson[],
                en,
                Number(data.me?.id),
              )}
          </>
        );
      }
      return comparison;
    }
    if (tab === "sales")
      return (
        <Link prefetch={false} href={href("lines", { receipt: String(r.receipt), period: "" })}>
          {t("كشف الإيصال", "Receipt statement")} #{String(r.receipt)}
        </Link>
      );
    if (admin && tab === "reconcile" && r.reconciliation === "missing_fee")
      return (
        <Action
          en={en}
          admin
          action="fee"
          hidden={{ id: r.receipt, direction: "charge" }}
          title={t("توثيق رسوم الإيصال", "Record receipt fee")}
          context={"#" + r.receipt + " · " + r.period}
          confirm={confirm}
        >
          {fields(en).sum}
          {fields(en).reference}
        </Action>
      );
    if (admin) return rowActions(tab, r, en);
    return null;
  };
  const tabActionPanel = admin
    ? controls(tab, undefined, en)
    : tab === "terms"
      ? controls(tab, data.me, en)
      : tab === "courses"
        ? filters.course && edit
          ? editor(edit, data.lessons, en, Number(data.me?.id))
          : editor({}, [], en, Number(data.me?.id))
        : null;
  const courseCommercialPanel =
    admin &&
    tab === "courses" &&
    filters.course &&
    edit &&
    Number(edit.version) > 0
      ? commercial(edit, true, en)
      : null;
  const pubLabels: Record<string, string> = {
    live: t("منشور", "Live"),
    private: t("خاص", "Private"),
    featured: t("مميز", "Featured"),
  };
  const activeFilterChips = [
    filters.receipt ? title("receipt") + " #" + filters.receipt : "",
    filters.kind ? word(filters.kind, en) : "",
    filters.publication
      ? t("الملف العام", "Public profile") +
        " · " +
        (pubLabels[filters.publication] ??
          statuses[filters.publication]?.[en ? 1 : 0] ??
          filters.publication)
      : "",
    filters.sort ? t("ترتيب", "Sort") + " · " + title(filters.sort) : "",
    filters.teacher ? `${t("المحاضر", "Instructor")} #${filters.teacher}` : "",
    filters.course ? `${t("الكورس", "Course")} #${filters.course}` : "",
    filters.period ? `${t("الشهر", "Month")}: ${filters.period}` : "",
    filters.search ? `${t("بحث", "Search")}: ${filters.search}` : "",
    filters.status
      ? `${t("الحالة", "Status")}: ${word(filters.status, en)}`
      : "",
  ].filter(Boolean);
  const desc = (!admin
    ? (
        {
          overview: [
            "مبيعاتك ومستحقاتك وآخر طلباتك.",
            "Your sales, earnings and requests.",
          ],
          courses: [
            "أنشئ كورسًا أو اختر إدارة لتقديم تعديل أو طلب تسعير.",
            "Create a course or choose Manage to request changes.",
          ],
          promos: [
            "تابع أكوادك وحدودها. طلب الكود يبدأ من إدارة الكورس.",
            "Track your codes. Request one from Manage course.",
          ],
        } as Record<string, [string, string]>
      )[tab]
    : null) ??
    tabDescriptions[tab] ?? [
      "إدارة عمليات المحاضرين والتسويات المالية.",
      "Manage instructor operations and financial settlements.",
    ];

  return (
    <section
      className="campus-admin teaching"
      dir={l === "ar" ? "rtl" : "ltr"}
      lang={l}
    >
      <OperationNotice en={en} />
      <header className="teaching-header">
        <div className="teaching-header-copy">
          <span className="teaching-eyebrow">
            {admin
              ? t(
                  "الإدارة المالية والمحاضرون",
                  "Instructor Operations & Finance",
                )
              : t("بوابة المحاضر", "Instructor Studio")}
          </span>
          <h1>
            {admin
              ? t("المحاضرون والتسويات", "Instructor finance")
              : t("مساحة المحاضر", "Instructor studio")}
            {" · "}
            {t(currentTabDef[1], currentTabDef[2])}
          </h1>
          <p className="teaching-header-desc">{t(desc[0], desc[1])}</p>
        </div>

        <div className="teaching-header-links">
          <Link
            className="teaching-ghost-btn"
            href={href(tab, { lang: l === "ar" ? "en" : "ar" })}
          >
            {t("English", "العربية")}
          </Link>
          {admin && (
            <>
              <Link className="teaching-ghost-btn" href="/instructor">
                {t("مساحة المحاضر", "Instructor view")}
              </Link>
              <Link
                className="teaching-ghost-btn"
                href="/control/ambassadors?tab=orders"
              >
                {t("السفراء والإيصالات", "Ambassadors & orders")}
              </Link>
            </>
          )}
        </div>
      </header>

      {/* Organized 2-Level Grouped Navigation */}
      <nav
        className="teaching-nav-shell"
        aria-label={t(
          "أقسام المحاضرين والتسويات",
          "Instructor workspace sections",
        )}
      >
        <div className="teaching-group-bar">
          {groups.map((group) => {
            const isCurrentGroup = group.id === activeGroup.id;
            return (
              <Link
                key={group.id}
                href={href(group.tabs[0][0])}
                prefetch={false}
                className={`teaching-group-pill${isCurrentGroup ? " is-active" : ""}`}
              >
                <span>{t(group.ar, group.en)}</span>
                <span className="teaching-group-count">
                  {group.tabs.length}
                </span>
              </Link>
            );
          })}
        </div>

        <div className="teaching-subtabs">
          {activeGroup.tabs.map(([key, arLabel, enLabel]) => (
            <Link
              key={key}
              href={href(key)}
              prefetch={false}
              className="teaching-subtab"
              aria-current={key === tab ? "page" : undefined}
            >
              {t(arLabel, enLabel)}
            </Link>
          ))}
        </div>

        {/* Mobile Grouped Navigation */}
        <div className="teaching-mobile-nav">
          <details key={tab}>
            <summary>
              {t(activeGroup.ar, activeGroup.en)} ·{" "}
              {t(currentTabDef[1], currentTabDef[2])}
            </summary>
            <div className="teaching-mobile-groups">
              {groups.map((group) => (
                <div key={group.id}>
                  <strong>{t(group.ar, group.en)}</strong>
                  <div className="teaching-mobile-links">
                    {group.tabs.map(([key, arLabel, enLabel]) => (
                      <Link
                        key={key}
                        href={href(key)}
                        prefetch={false}
                        className="teaching-subtab"
                        aria-current={key === tab ? "page" : undefined}
                      >
                        {t(arLabel, enLabel)}
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </details>
        </div>
      </nav>

      {supported.includes("period") && (
        <p className="report-scope">
          {filters.period
            ? t("شهر القاهرة", "Cairo month") + " · " + filters.period
            : t("كل الفترات", "All periods")}{" "}
          ·{" "}
          {tab === "cash"
            ? t("بتاريخ حركة النقد", "Cash event date")
            : ["lines", "wallet", "payouts"].includes(tab)
              ? t("شهر الاستحقاق", "Settlement month")
              : tab === "expenses"
                ? t("شهر الخدمة", "Service month")
                : t(
                    "المبيعات بشهر التحصيل مع المرتجعات التراكمية",
                    "Sales by capture month including cumulative refunds",
                  )}
          {["wallet", "payouts", "overview", "people"].includes(tab) &&
            t(" · المحفظة لكل الكورسات", " · Wallet covers all courses")}
          {["people", "courses", "overview", "promos"].includes(tab) &&
            t(
              " · حالة الإتاحة والطلبات حالية",
              " · Availability and requests are current",
            )}
          {tab === "people" &&
            t(" · الرصيد لكل الفترات", " · Balance across all periods")}
        </p>
      )}
      {tab === "sales" && (
        <p>
          {t(
            "اختر التفاصيل لمراجعة الرسوم والخصم والعمولة لكل إيصال.",
            "Expand a receipt to check fees, discount funding and commissions.",
          )}
        </p>
      )}
      {tab === "promos" && (
        <Link className="campus-alt" href={href("courses")}>
          {t(
            "طلب كود خصم من إدارة كورس منشور",
            "Request a code from Manage course",
          )}
        </Link>
      )}
      {/* Executive Summary + Collapsible Domain Clusters (Progressive Disclosure) */}
      {data.summary &&
        (() => {
          const s = data.summary as Record<string, unknown>;
          const entries = Object.entries(s);
          const num = (k: string) => Number(s[k] ?? 0);
          const fmt = (k: string) =>
            display(k, k === "estimate" ? s[k] : (s[k] ?? 0));

          if (entries.length <= 6) {
            return (
              <Metrics
                items={entries.map(([k, v]) => [
                  title(k),
                  display(k, k === "estimate" ? v : (v ?? 0)),
                ])}
              />
            );
          }

          const alertKeys = new Set(["missing", "pending", "loss"]);
          const clusters: {
            id: string;
            ar: string;
            en: string;
            keys: string[];
            preview: [string, string][];
            links: [string, string, string][];
            icon: "sales" | "costs" | "wallet" | "ops";
          }[] = [
            {
              id: "sales",
              ar: "المبيعات والتحصيل والخصومات",
              en: "Sales, collections & discounts",
              keys: [
                "gross",
                "discount",
                "due",
                "refunded",
                "net",
                "orders",
                "students",
                "uses",
              ],
              preview: [
                [title("due"), fmt("due")],
                [title("orders"), fmt("orders")],
              ],
              links: [
                ["sales", "جدول المبيعات", "Sales table"],
                ["cash", "حركة التحصيل", "Cash movements"],
                ["promos", "الخصومات", "Promos"],
              ],
              icon: "sales",
            },
            {
              id: "costs",
              ar: "التكاليف والعمولات والرسوم",
              en: "Costs, fees & commissions",
              keys: [
                "commission",
                "fees",
                "missing",
                "ambassador",
                "costs",
                "expenses",
                "overhead",
                "loss",
                "profit",
              ],
              preview: [
                [title("commission"), fmt("commission")],
                [title("expenses"), fmt("expenses")],
              ],
              links: admin
                ? [
                    ["fees", "رسوم الدفع", "Fees"],
                    ["expenses", "المصروفات", "Expenses"],
                    ["closing", "الإقفال الشهري", "Settlement"],
                  ]
                : [["attribution", "أداء الأكواد", "Attribution"]],
              icon: "costs",
            },
            {
              id: "wallet",
              ar: "المحافظ والمستحقات والتحويلات",
              en: "Wallets, earnings & payouts",
              keys: [
                "earnings",
                "estimate",
                "finalized",
                "paid",
                "reserved",
                "balance",
              ],
              preview: [
                [title("finalized"), fmt("finalized")],
                [title("balance"), fmt("balance")],
              ],
              links: [
                ["wallet", "المحفظة", "Wallet"],
                ["payouts", "التحويلات", "Payouts"],
                ["lines", "المستحقات", "Statements"],
              ],
              icon: "wallet",
            },
            {
              id: "ops",
              ar: "المحاضرون والكورسات والموافقات",
              en: "Instructors, catalog & approvals",
              keys: ["active", "published", "pending"],
              preview: [
                [
                  Object.hasOwn(s, "active")
                    ? title("active")
                    : title("published"),
                  Object.hasOwn(s, "active") ? fmt("active") : fmt("published"),
                ],
                [title("pending"), fmt("pending")],
              ],
              links: admin
                ? [
                    ["people", "المحاضرون", "Instructors"],
                    ["requests", "الموافقات", "Approvals"],
                    ["courses", "الكورسات", "Courses"],
                  ]
                : [
                    ["courses", "الكورسات", "Courses"],
                    ["requests", "الموافقات", "Approvals"],
                  ],
              icon: "ops",
            },
          ];

          const covered = new Set(clusters.flatMap((c) => c.keys));
          const extraKeys = Object.keys(s).filter((k) => !covered.has(k));
          if (extraKeys.length > 0) {
            clusters.push({
              id: "other",
              ar: "مؤشرات إضافية",
              en: "Additional metrics",
              keys: extraKeys,
              preview: [[title(extraKeys[0]), fmt(extraKeys[0])]],
              links: [],
              icon: "ops",
            });
          }

          const clusterIcon = (kind: "sales" | "costs" | "wallet" | "ops") => {
            if (kind === "sales")
              return (
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3 3v18h18" />
                  <path d="m7 15 4-4 3 3 6-7" />
                </svg>
              );
            if (kind === "costs")
              return (
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v10M15 9.5c0-1.1-1.3-2-3-2s-3 .9-3 2 1.3 2 3 2 3 .9 3 2-1.3 2-3 2-3-.9-3-2" />
                </svg>
              );
            if (kind === "wallet")
              return (
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="2" y="5" width="20" height="14" rx="2" />
                  <path d="M16 12h4" />
                </svg>
              );
            return (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            );
          };

          const hasAlerts = num("pending") > 0;

          return (
            <>
              {/* 4 High-Signal Executive Cards */}
              <div
                className="teaching-exec-grid"
                aria-label={t("الملخص التنفيذي", "Executive summary")}
              >
                <article className="teaching-exec-card">
                  <div className="teaching-exec-top">
                    <span>{t("صافي التحصيل", "Net collections")}</span>
                    <span className="teaching-exec-icon">
                      {clusterIcon("sales")}
                    </span>
                  </div>
                  <div className="teaching-exec-value">{fmt("net")}</div>
                  {num("missing") > 0 && admin && (
                    <Link href={href("reconcile", { status: "missing_fee" })}>
                      {fmt("missing")} {t("رسوم غير موثقة", "unverified fees")}
                    </Link>
                  )}
                  <div className="teaching-exec-meta">
                    <span>
                      {fmt("orders")} {t("طلب", "orders")}
                    </span>
                    <span>·</span>
                    <span>
                      {fmt("students")} {t("طالب", "students")}
                    </span>
                  </div>
                </article>

                <article className="teaching-exec-card is-amber">
                  <div className="teaching-exec-top">
                    <span>
                      {admin
                        ? t("ربح المنصة قبل الضريبة", "Platform profit")
                        : t("أرباح مقفلة", "Finalized earnings")}
                    </span>
                    <span className="teaching-exec-icon">
                      {clusterIcon("costs")}
                    </span>
                  </div>
                  <div className="teaching-exec-value">
                    {admin ? fmt("profit") : fmt("earnings")}
                  </div>
                  <div className="teaching-exec-meta">
                    <span>
                      {admin
                        ? `${title("commission")}: ${fmt("commission")}`
                        : `${t("تقديري غير مقفل", "Unsettled estimate")}: ${fmt("estimate")}`}
                    </span>
                  </div>
                </article>

                <article className="teaching-exec-card is-green">
                  <div className="teaching-exec-top">
                    <span>
                      {admin
                        ? t("المستحق النهائي للمحاضرين", "Finalized payables")
                        : t("الرصيد بعد الحجز", "Available balance")}
                    </span>
                    <span className="teaching-exec-icon">
                      {clusterIcon("wallet")}
                    </span>
                  </div>
                  <div className="teaching-exec-value">
                    {admin ? fmt("finalized") : fmt("balance")}
                  </div>
                  <div className="teaching-exec-meta">
                    <span>
                      {t("كل الكورسات", "All courses")} · {title("paid")}:{" "}
                      {fmt("paid")}
                    </span>
                    <span>·</span>
                    <span>
                      {title("reserved")}: {fmt("reserved")}
                    </span>
                  </div>
                </article>

                <article className="teaching-exec-card is-slate">
                  <strong>{t("حاليًا", "Currently")}</strong>
                  <div className="teaching-exec-top">
                    <span>
                      {Object.hasOwn(s, "active")
                        ? t("المحاضرون النشطون", "Active instructors")
                        : t("الكورسات المتاحة للبيع", "Published courses")}
                    </span>
                    <span className="teaching-exec-icon">
                      {clusterIcon("ops")}
                    </span>
                  </div>
                  <div className="teaching-exec-value">
                    {Object.hasOwn(s, "active")
                      ? fmt("active")
                      : fmt("published")}
                  </div>
                  <div className="teaching-exec-meta">
                    {hasAlerts ? (
                      <>
                        {num("pending") > 0 && (
                          <span className="teaching-badge is-warn">
                            {fmt("pending")} {t("قيد المراجعة", "pending")}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="teaching-badge is-good">
                        {t("لا توجد مراجعات معلقة", "No pending requests")}
                      </span>
                    )}
                  </div>
                </article>
              </div>

              {/* 4 Organized Collapsible Metric Blocks */}
              <section
                aria-label={t(
                  "تفاصيل المؤشرات حسب القسم",
                  "Detailed metric groups",
                )}
              >
                <div className="teaching-clusters-head">
                  <h2>
                    {t(
                      "التفاصيل المالية والتشغيلية (مقسّمة حسب القسم)",
                      "Detailed breakdown by category",
                    )}
                  </h2>
                  <small>
                    {t(
                      "اضغط على أي قسم لعرض أرقامه التفصيلية",
                      "Expand any section to view its detailed breakdown",
                    )}
                  </small>
                </div>

                <div className="teaching-clusters">
                  {clusters.map((cluster) => {
                    const presentKeys = cluster.keys.filter((k) =>
                      Object.hasOwn(s, k),
                    );
                    if (!presentKeys.length) return null;
                    return (
                      <details key={cluster.id} className="teaching-cluster">
                        <summary>
                          <span className="teaching-cluster-icon">
                            {clusterIcon(cluster.icon)}
                          </span>
                          <div className="teaching-cluster-title">
                            <strong>{t(cluster.ar, cluster.en)}</strong>
                            <div className="teaching-cluster-preview">
                              {cluster.preview.map(([labelText, valText]) => (
                                <span key={labelText}>
                                  {labelText}: <b>{valText}</b>
                                </span>
                              ))}
                            </div>
                          </div>
                          <span className="teaching-cluster-chevron">
                            {presentKeys.length} {t("مؤشرات", "items")}
                          </span>
                        </summary>

                        <div className="teaching-cluster-body">
                          <dl className="teaching-ledger-grid">
                            {presentKeys.map((k) => {
                              const isAlert = alertKeys.has(k) && num(k) > 0;
                              return (
                                <div
                                  key={k}
                                  className={`teaching-ledger-row${isAlert ? " is-alert" : ""}`}
                                >
                                  <dt>{title(k)}</dt>
                                  <dd>{fmt(k)}</dd>
                                </div>
                              );
                            })}
                          </dl>

                          {cluster.links.length > 0 && (
                            <div className="teaching-cluster-links">
                              {cluster.links.map(
                                ([targetTab, arLbl, enLbl]) => (
                                  <Link
                                    key={targetTab}
                                    prefetch={false}
                                    className="teaching-mini-link"
                                    href={href(targetTab)}
                                  >
                                    {t(arLbl, enLbl)} ←
                                  </Link>
                                ),
                              )}
                            </div>
                          )}
                        </div>
                      </details>
                    );
                  })}
                </div>
              </section>
            </>
          );
        })()}

      {/* Collapsible Filter Drawer (clean by default, auto-open when filtered) */}
      {activeFilterChips.length > 0 && (
        <Link href={path + "?tab=" + tab + "&lang=" + l}>
          {t("مسح التصفية", "Reset filters")}
        </Link>
      )}
      {supported.length > 0 && (
        <details
          className="teaching-filter-card"
          open={activeFilterChips.length > 0}
        >
          <summary>
            <div className="teaching-filter-head">
              <strong>
                {t("البحث والتصفية", "Search & Filters")}
                {activeFilterChips.length > 0
                  ? ` (${activeFilterChips.length})`
                  : ""}
              </strong>
              {activeFilterChips.length > 0 && (
                <div className="teaching-active-chips">
                  {activeFilterChips.map((chip) => (
                    <span key={chip} className="teaching-chip">
                      {chip}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <span className="teaching-cluster-chevron">
              <span className="filter-open-label">
                {t("فتح الفلاتر", "Open filters")}
              </span>
              <span className="filter-close-label">
                {t("إغلاق الفلاتر", "Close filters")}
              </span>
            </span>
          </summary>

          <div className="teaching-filter-body">
            <form className="filters" action={path}>
              <input type="hidden" name="tab" value={tab} />
              <input type="hidden" name="lang" value={l} />
              {tab === "requests" && (
                <label>
                  {t("نوع الطلب", "Request type")}
                  <select name="kind" defaultValue={filters.kind}>
                    <option value="">{t("الكل", "All")}</option>
                    {["content", "price", "promo"].map((k) => (
                      <option key={k} value={k}>
                        {word(k, en)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {tab === "people" && (
                <label>
                  {t("الملف العام", "Public profile")}
                  <select name="publication" defaultValue={filters.publication}>
                    <option value="">{t("الكل", "All")}</option>
                    <option value="live">{t("منشور", "Live")}</option>
                    <option value="private">{t("خاص", "Private")}</option>
                    <option value="featured">{t("مميز", "Featured")}</option>
                    {Object.entries(statuses).map(([v, label]) => (
                      <option key={v} value={v}>
                        {label[l === "ar" ? 0 : 1]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {supported.includes("receipt") &&
                input(
                  "receipt",
                  t("رقم الإيصال", "Receipt ID"),
                  filters.receipt,
                  "number",
                  false,
                )}
              {supported.includes("teacher") &&
                input(
                  "teacher",
                  t("رقم المحاضر", "Instructor ID"),
                  filters.teacher,
                  "number",
                  false,
                )}
              {supported.includes("course") &&
                input(
                  "course",
                  t("رقم الكورس", "Course ID"),
                  filters.course,
                  "number",
                  false,
                )}
              {supported.includes("period") &&
                input(
                  "period",
                  t("الشهر · القاهرة", "Month · Cairo"),
                  filters.period,
                  "month",
                  false,
                )}
              {supported.includes("sort") && (
                <label>
                  {t("ترتيب", "Sort")}
                  <select name="sort" defaultValue={filters.sort}>
                    <option value="">{t("الأحدث", "Newest")}</option>
                    <option value="net">
                      {t("الأعلى صافيًا", "Highest net")}
                    </option>
                    {tab === "sales" ? (
                      <option value="date">
                        {t("تاريخ التحصيل", "Capture date")}
                      </option>
                    ) : (
                      <option value="status">{t("الحالة", "Status")}</option>
                    )}
                  </select>
                </label>
              )}
              {supported.includes("search") &&
                input(
                  "search",
                  t("بحث", "Search"),
                  filters.search,
                  "search",
                  false,
                )}
              {supported.includes("status") && (
                <label>
                  {t("الحالة", "Status")}
                  <select name="status" defaultValue={filters.status || ""}>
                    <option value="">{t("الكل", "All")}</option>
                    {(statusOptions[tab] || "")
                      .split(" ")
                      .filter(
                        (v) => !(tab === "requests" && admin && v === "draft"),
                      )
                      .map((v) => (
                        <option value={v} key={v}>
                          {word(v, en)}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <div className="teaching-filter-actions">
                <button className="campus-btn">{t("تطبيق", "Apply")}</button>
                <Link
                  className="teaching-clear-link"
                  href={path + "?tab=" + tab + "&lang=" + l}
                >
                  {t("مسح", "Clear")}
                </Link>
              </div>
            </form>

            <details className="teaching-guide">
              <summary>
                {t(
                  "ملاحظات قواعد الاحتساب والتوقيت",
                  "Accounting & Cairo timezone notes",
                )}
              </summary>
              <p>
                {t(
                  "حركة النقد حسب شهر العملية بتوقيت القاهرة. المبيعات حسب شهر التحصيل وتظهر المرتجعات التراكمية. الكشوف حسب شهر الإقفال، والمحفظة لكل كورسات المحاضر. التقدير قبل المصروفات والرسوم غير الموثقة.",
                  "Cash movements use the Cairo event month. Sales by capture month include cumulative refunds. Statements use closing month. Wallet covers all courses. Estimates exclude unallocated costs and missing fees.",
                )}
              </p>
              {tab === "requests" && (
                <p>
                  {t(
                    "تظهر المبالغ بالجنيه والنسب بالمائة. يسري الاعتماد فورًا.",
                    "Amounts in EGP and rates in percent. Approval takes effect immediately.",
                  )}
                </p>
              )}
              {tab === "lines" && (
                <p>
                  التوزيع بحسب صافي التحصيل المؤهل قبل الرسوم. تفاصيل التوزيع
                  بالقرش، والقيود السالبة تسويات لاحقة.
                </p>
              )}
            </details>
          </div>
        </details>
      )}

      {/* Organized Actions Workbench */}
      {(tabActionPanel || courseCommercialPanel) && (
        <section className="teaching-workbench">
          <div className="teaching-workbench-head">
            <h2>{t("الإجراءات والعمليات", "Actions & Controls")}</h2>
            <small>
              {t(
                "اضغط على أي إجراء لفتح النموذج الخاص به",
                "Select an action below to expand its form",
              )}
            </small>
          </div>
          <div className="teaching-actions-grid">
            {tabActionPanel}
            {courseCommercialPanel}
          </div>
        </section>
      )}

      {/* Monthly Trend Visualization */}
      {tab === "overview" && rows.length > 0 && (
        <figure className="trend">
          <figcaption>
            <span>
              {!admin
                ? t(
                    "المحصّل ومستحقاتي حسب الشهر",
                    "Collections and earnings by month",
                  )
                : t(
                    "المحصّل والربح قبل الضريبة · حسب الشهر",
                    "Collections and profit before tax · monthly",
                  )}
            </span>
            <span className="teaching-trend-legend">
              <span>
                <em style={{ background: "#082759" }} />
                {t("المحصّل", "Collected")}
              </span>
              <span>
                <em style={{ background: "#a95200" }} />
                {admin
                  ? t("ربح المنصة", "Platform profit")
                  : t("مستحقاتي", "My earnings")}
              </span>
              <span>
                <em style={{ background: "#b32d2d" }} />
                {t("عجز", "Deficit")}
              </span>
            </span>
          </figcaption>
          {rows.map((row) => (
            <div key={String(row.period)}>
              <b>{String(row.period)}</b>
              {["due", admin ? "profit" : "earnings"].map((k) => (
                <div key={k}>
                  <span>
                    {title(k)} · {display(k, row[k])}
                  </span>
                  <i
                    aria-hidden="true"
                    style={{
                      width:
                        (Math.abs(Number(row[k] || 0)) * 100) /
                          Math.max(
                            1,
                            ...rows.flatMap((r) => [
                              Number(r.due || 0),
                              Math.abs(
                                Number((admin ? r.profit : r.earnings) || 0),
                              ),
                            ]),
                          ) +
                        "%",
                      background:
                        Number(row[k]) < 0
                          ? "#b32d2d"
                          : k === "due"
                            ? "#082759"
                            : "#a95200",
                    }}
                  />
                </div>
              ))}
            </div>
          ))}
        </figure>
      )}

      {/* Structured Data Table Card */}
      <section className="teaching-data-card">
        <div className="teaching-data-head">
          <h2>{t(currentTabDef[1], currentTabDef[2])}</h2>
          <span className="teaching-data-count">
            {rows.length} {t("سجل في هذه الصفحة", "rows on page")}
          </span>
        </div>

        <ReportTable
          tab={tab}
          admin={admin}
          en={en}
          rows={rows}
          actions={actions}
          render={render}
          title={title}
        />
        <div className="teaching-footer-bar">
          <div className="campus-pager" style={{ marginBlock: 0 }}>
            {page > 1 && (
              <Link href={href(tab, { ...filters, page: String(page - 1) })}>
                {t("السابق", "Previous")}
              </Link>
            )}
            <span style={{ fontSize: 13, fontWeight: 800, color: "#52647c" }}>
              {t("صفحة", "Page")} {page}
            </span>
            {data.hasNext && (
              <Link href={href(tab, { ...filters, page: String(page + 1) })}>
                {t("التالي", "Next")}
              </Link>
            )}
          </div>
          <Action
            en={en}
            admin={admin}
            open
            action="export"
            hidden={{ ...filters, tab }}
            title={t("تنزيل الصفحة · JSON بالقرش", "Download JSON · piastres")}
          />
        </div>
      </section>
    </section>
  );
}
