import ProfilePanel from "./profile-panel";
import {statuses} from "./bio";
import Link from "next/link";
import { getClient } from "@/db";
import { report, size } from "./reports";
import type { Actor } from "./service";
import { Action, Lessons, type Lesson } from "./actions";
import {
  amount,
  Metrics,
  Table,
  language,
  translate,
  type Query,
} from "../campus/ui";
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
      ["public","الملف الشخصي العام","Public Profile"],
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
    "ملخص الأداء الشهري وصافي التحصيل والأرباح عبر المحاضرين والكورسات.",
    "Monthly summary of collections, net revenue, and profit.",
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
  if (["rejected", "suspended", "deactivated", "failed", "reversed", "cancelled"].includes(v))
    return "is-bad";
  return "";
}
const labels: Record<string, string> = {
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
  "gross discount due refunded net fees ambassador finalized paid reserved balance commission expenses earnings profit overhead loss price amount estimate budget cash subsidy referral_shift fixed_discount minimum promo_discount original_commission settled_cash costs".split(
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
function select(name: string, label: string, values: string) {
  return (
    <label>
      {label}
      <select name={name}>
        {values.split(" ").map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
}
const reason = input("reason", "السبب أو مرجع القرار"),
  reference = input("reference", "المرجع الموثّق"),
  sum = input("amount", "المبلغ بالجنيه"),
  id = input("id", "رقم السجل"),
  teacher = input("teacher", "رقم المحاضر"),
  month = input("period", "شهر الخدمة", "", "month");
const terms = (
  <>
    {input("rate", "عمولة المنصة %", 15)}
    {select("policy", "تمويل التشغيل", "shared platform")}
    {select("referral", "تمويل عمولة السفير", "shared platform teacher")}
    {input("budget", "سقف التكاليف المباشرة شهريًا بالجنيه", 0)}
    {input("notice", "نص الاتفاق ومرجع الإخطار")}
  </>
);
const confirm = "تأكيد تسجيل العملية في السجل؟";
type Row = Record<string, unknown>;
function controls(tab: string, me?: Row | null) {
  switch (tab) {
    case "people":
      return (
        <>
          <Action
            admin
            title="إنشاء دعوة وإرسالها بالبريد لمدة ٧٢ ساعة"
            action="invite"
            confirm="إرسال دعوة التدريس إلى البريد المسجل؟"
          >
            {input("name", "الاسم")}
            {input("email", "البريد", "", "email")}
            {terms}
          </Action>
          <Action
            admin
            title="تجديد الدعوة أو إعادة دعوة حساب أُلغي قبل القبول"
            action="resend"
            confirm="سيُلغى الرابط السابق وتُرسل دعوة جديدة بالبريد لمدة ٧٢ ساعة. متابعة؟"
          >
            {id}
          </Action>
          <Action
            admin
            title="تغيير الحالة أو إلغاء الدعوة"
            action="status"
            confirm="الإيقاف يوقف بيع جميع كورسات المحاضر. إعادة التفعيل تتطلب إعادة العرض يدويًا."
          >
            {id}
            {select("status", "الحالة", "suspended active deactivated")}
            {reason}
          </Action>
          <Action
            admin
            title="تعديل الملف والصلاحيات"
            action="edit"
            confirm={confirm}
          >
            {id}
            {input("name", "الاسم")}
            {select("permission", "الصلاحية", "edit read")}
          </Action>
          <Action
            admin
            title="تحديث الاتفاق"
            action="terms"
            confirm="يبدأ الاتفاق فور الحفظ وتبقى الطلبات السابقة بشروطها الأصلية. متابعة؟"
          >
            {id}
            {terms}
          </Action>
        </>
      );
    case "legacy":
      return (
        <Action
          admin
          title="ربط كورس قديم"
          action="map"
          confirm="تحققت من الملكية والمحتوى والسعر؟ ستنتهي صلاحية المحاضر الإداري القديم على الكورس، ولن تنشأ مستحقات بأثر رجعي."
        >
          {id}
          {teacher}
          {reason}
        </Action>
      );
    case "fees":
      return (
        <Action
          admin
          action="fee"
          title="توثيق رسوم فعلية أو رد رسوم"
          confirm={confirm}
        >
          {input("id", "رقم الطلب")}
          {select("direction", "الاتجاه", "charge reverse")}
          {sum}
          {reference}
        </Action>
      );
    case "expenses":
      return (
        <>
          <Action admin action="expense" title="مصروف جديد" confirm={confirm}>
            {month}
            {select(
              "category",
              "الفئة",
              "hosting video support tools marketing maintenance admin domain",
            )}
            {input("description", "التفاصيل ومرجع الموافقة")}
            {sum}
            {reference}
            {input("paid", "تاريخ السداد", "", "date")}
            {select("scope", "نطاق التوزيع", "platform global teacher course")}
            {input(
              "target",
              "رقم المحاضر أو الكورس للتكلفة المباشرة",
              "",
              "text",
              false,
            )}
          </Action>
          <Action
            admin
            action="approveCost"
            title="اعتماد المصروف"
            confirm={confirm}
          >
            {id}
          </Action>
          <Action
            admin
            action="voidCost"
            title="إلغاء المسودة"
            confirm={confirm}
          >
            {id}
          </Action>
          <Action
            admin
            action="reverseCost"
            title="عكس مصروف معتمد قبل الإقفال"
            confirm={confirm}
          >
            {id}
            <label>
              سبب التصحيح
              <input name="reason" required maxLength={500} />
            </label>
          </Action>
        </>
      );
    case "closing":
      return (
        <Action admin action="preview" title="معاينة تسوية كل المحاضرين" open>
          {month}
        </Action>
      );
    case "payouts":
      return (
        <>
          <Action admin title="حجز دفعة" action="reserve" confirm={confirm}>
            {teacher}
            {month}
            {sum}
          </Action>
          <Action
            admin
            title="تسجيل نتيجة التحويل"
            action="transfer"
            confirm="تحققت من الإثبات؟ هذا الإجراء يسجل التحويل فقط."
          >
            {id}
            {select("status", "النتيجة", "paid failed cancelled reversed")}
            {input("reference", "مرجع التحويل عند الدفع", "", "text", false)}
            {reason}
          </Action>
        </>
      );
    case "courses":
      return (
        <Action
          admin
          action="visibility"
          title="إيقاف أو إعادة العرض"
          confirm={confirm}
        >
          {input("id", "رقم الكورس")}
          {select("selling", "متاح للبيع", "no yes")}
          {reason}
        </Action>
      );
    case "promos":
      return (
        <Action admin action="promoStatus" title="حالة الكود" confirm={confirm}>
          {input("code", "الكود")}
          {select("enabled", "تفعيل", "no yes")}
        </Action>
      );
    case "terms":
      return me ? (
        <>
          <p>
            {String(me.name)} · {String(me.accepted)} · ••••
            {String(me.destination || "—")}
          </p>
          <Action action="profile" title="بيانات المحاضر" confirm={confirm}>
            {input("name", "الاسم", me.name)}
            {input("bio", "نبذة", me.bio, "text", false)}
            {input(
              "destination",
              "آخر ٤ أرقام فقط من وجهة التحويل",
              me.destination,
            )}
          </Action>
          <Link href="/account">أمان الحساب</Link>
        </>
      ) : null;
  }
}
function editor(r: Row = {}, lessons: Lesson[] = []) {
  const hidden = { course: r.course || "", version: r.version || 0 };
  return (
    <>
      <Action
        title={r.course ? "تقديم تعديل محتوى" : "تقديم كورس جديد"}
        action="submit"
        hidden={{ ...hidden, kind: "content" }}
      >
        {input("title", "عنوان الكورس", r.title)}
        {input("tag", "الجامعة أو المادة", r.tag, "text", false)}
        <label>
          الوصف
          <textarea
            name="description"
            required
            defaultValue={String(r.description || "")}
          />
        </label>
        {input("thumbnail", "صورة الغلاف HTTPS", r.thumbnail, "url", false)}
        {input("requirements", "المتطلبات", r.requirements, "text", false)}
        {input("price", "السعر بالجنيه", Number(r.price ?? 0) / 100)}
        <Lessons initial={lessons} />
        {reason}
      </Action>
      {!!r.course && commercial(r, false)}
    </>
  );
}
function commercial(r: Row, admin: boolean) {
  const hidden = { course: r.course, version: r.version };
  return (
    <>
      <Action
        action="submit"
        admin={admin}
        title="طلب تغيير السعر"
        hidden={{ ...hidden, kind: "price" }}
      >
        {input("price", "السعر المقترح بالجنيه")}
        {reason}
      </Action>
      <Action
        action="submit"
        admin={admin}
        title="طلب كود خصم"
        hidden={{ ...hidden, kind: "promo" }}
      >
        {input("code", "الكود يبدأ بـ EM")}
        {select("mode", "نوع الخصم", "percentage fixed")}
        {input("discount", "النسبة أو القيمة بالجنيه")}
        {input("minimum", "أقل قيمة للطلب بالجنيه", 0)}
        {input("personal", "حد الاستخدام للطالب", 1)}
        {input("cap", "الحد الأقصى للاستخدام")}
        {input("ends", "ينتهي في بداية يوم", "", "date")}
        {select("funding", "تمويل الخصم", "shared platform teacher")}
        {reason}
      </Action>
    </>
  );
}

export default async function Portal({ actor, q }: { actor: Actor; q: Query }) {
  const admin = !!actor.admin,
    l = language(q),
    t = translate(l),
    groups = admin ? adminGroups : instructorGroups,
    tabs = groups.flatMap((g) => g.tabs);
  if (!admin && q.tab==="public") return <ProfilePanel actor={actor} en={l==="en"} page={q.page}/>;
  const currentTabDef = tabs.find((x) => x[0] === q.tab) ?? tabs[0];
  const tab = currentTabDef[0];
  const activeGroup =
    groups.find((g) => g.tabs.some((x) => x[0] === tab)) ?? groups[0];
  const filters = Object.fromEntries(
    ["teacher", "course", "period", "page", "search", "status", "lang", "publication"].map(
      (k) => [k, typeof q[k] === "string" ? q[k] : ""],
    ),
  );
  const path = admin ? "/control/teaching" : "/instructor";
  const href = (key: string, params: Row = {}) =>
    path +
    "?" +
    new URLSearchParams({
      ...filters,
      tab: key,
      page: "1",
      search: "",
      publication: "",
      status: "",
      ...params,
    });
  const page = Number(filters.page) || 1;
  const title = (key: string) =>
    t(labels[key] || key, key.replaceAll("_", " "));
  const display = (key: string, value: unknown): string => {
    if (value == null) return "—";
    if (value instanceof Date)
      return value.toLocaleString(l === "ar" ? "ar-EG" : "en-GB", {
        timeZone: "Africa/Cairo",
      });
    if (typeof value === "boolean")
      return value ? t("نعم", "Yes") : t("لا", "No");
    if (typeof value === "object") return JSON.stringify(value, null, 2);
    if (moneyKeys.includes(key) && Number.isFinite(Number(value)))
      return amount(Number(value), l);
    if (["rate", "referral_rate", "rate_discount"].includes(key))
      return Number(value) / 100 + "%";
    return String(value);
  };
  let data;
  try {
    data = await getClient().begin((tx) =>
      report(tx, actor, { ...filters, tab }),
    );
  } catch (e) {
    if (
      !admin &&
      e instanceof ProgramError &&
      e.message === "عضوية التدريس غير نشطة"
    )
      return (
        <section className="campus-admin campus-panel">
          <h1>مساحة المحاضر</h1>
          <p>افتح رابط الدعوة المرسل إلى بريدك الإلكتروني لتفعيل حساب المحاضر.</p>
          <Link href="/signin?next=/instructor">تسجيل الدخول بحساب محاضر آخر</Link>
        </section>
      );
    return (
      <section role="alert" className="campus-error">
        {e instanceof ProgramError ? e.message : "تعذر تحميل البيانات"} ·{" "}
        <Link href={path}>إعادة المحاولة</Link>
      </section>
    );
  }
  const rows: Row[] = data.rows;
  const columns = Object.keys(rows[0] || {});
  const edit = rows[0];
  const render = (key: string, r: Row) => {
    if(key==="publication"){
      const v=r[key] as {status:string;live:boolean;featured:boolean;priority:number;completion:number;updated?:Date};
      return <Link href={`/control/teaching/${r.id}?tab=public&lang=${l}`}>
        {statuses[v.status]?.[l==="en"?1:0]} · {v.completion}%<br/>
        {v.live?t("منشور","Live"):t("خاص","Private")} {v.featured?"★":""} · #{v.priority}
        {v.updated&&<><br/>{new Date(v.updated).toLocaleDateString(l==="ar"?"ar-EG":"en-GB")}</>}
      </Link>;
    }
    const value = display(key, r[key]);
    if (r[key] != null && (key === "course" || (key === "teacher" && admin)))
      return <Link href={href("sales", { [key]: value })}>{value}</Link>;
    if (key === "status" && typeof r[key] === "string") {
      return (
        <span className={`teaching-badge ${statusTone(value)}`}>{value}</span>
      );
    }
    if (
      value.length > 90 ||
      (typeof r[key] === "object" && r[key] && !(r[key] instanceof Date))
    )
      return (
        <details>
          <summary>{title(key)}</summary>
          <pre dir="auto">{value}</pre>
        </details>
      );
    return value;
  };
  const actions = (r: Row) => {
    if (tab === "people")
      return (
        <Link href={`/control/teaching/${r.id}?lang=${l}`} prefetch={false}>
          {t("ملف المحاضر", "Instructor profile")}
        </Link>
      );
    if (tab === "courses")
      return (
        <Link href={href("courses", { course: String(r.course) })}>
          {admin ? "تفاصيل" : "إدارة"}
        </Link>
      );
    if (tab === "requests") {
      if (admin && r.status === "pending")
        return (
          <Action
            admin
            action="review"
            title="مراجعة"
            hidden={{ id: r.id }}
            confirm="الموافقة تنفذ التغيير فورًا، بما في ذلك نشر المحتوى أو السعر أو تمويل الخصم. متابعة؟"
          >
            {select("status", "القرار", "changes rejected approved")}
            {input("feedback", "الملاحظات")}
          </Action>
        );
      if (!admin) {
        const proposal = r.proposal as Row;
        return (
          <>
            {["draft", "pending"].includes(String(r.status)) && (
              <Action
                action="cancel"
                title="سحب"
                hidden={{ id: r.id }}
                confirm={confirm}
              />
            )}
            {r.kind === "content" &&
              ["draft", "changes", "rejected"].includes(String(r.status)) &&
              editor(
                { ...proposal, course: r.course, version: r.version },
                proposal.lessons as Lesson[],
              )}
          </>
        );
      }
    }
    return null;
  };
  const extra = ["people", "courses", "requests"].includes(tab);
  const tabActionPanel = admin
    ? controls(tab)
    : tab === "terms"
      ? controls(tab, data.me)
      : tab === "courses"
        ? filters.course && edit
          ? editor(edit, data.lessons)
          : editor()
        : null;
  const courseCommercialPanel =
    admin && tab === "courses" && filters.course && edit
      ? commercial(edit, true)
      : null;
  const activeFilterChips = [
    filters.teacher ? `${t("المحاضر", "Instructor")} #${filters.teacher}` : "",
    filters.course ? `${t("الكورس", "Course")} #${filters.course}` : "",
    filters.period ? `${t("الشهر", "Month")}: ${filters.period}` : "",
    filters.search ? `${t("بحث", "Search")}: ${filters.search}` : "",
    filters.status ? `${t("الحالة", "Status")}: ${filters.status}` : "",
  ].filter(Boolean);
  const desc = tabDescriptions[tab] ?? [
    "إدارة عمليات المحاضرين والتسويات المالية.",
    "Manage instructor operations and financial settlements.",
  ];

  return (
    <section
      className="campus-admin teaching"
      dir={l === "ar" ? "rtl" : "ltr"}
      lang={l}
    >
      {/* Unified Brand Header */}
      <header className="teaching-header">
        <div className="teaching-header-copy">
          <span className="teaching-eyebrow">
            {admin
              ? t("الإدارة المالية والمحاضرون", "Instructor Operations & Finance")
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
        aria-label={t("أقسام المحاضرين والتسويات", "Instructor workspace sections")}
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

          const hasAlerts = num("pending") > 0 || num("missing") > 0;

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
                        : t("أرباح المحاضر", "Instructor earnings")}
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
                        : `${title("estimate")}: ${fmt("estimate")}`}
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
                      {title("paid")}: {fmt("paid")}
                    </span>
                    <span>·</span>
                    <span>
                      {title("reserved")}: {fmt("reserved")}
                    </span>
                  </div>
                </article>

                <article className="teaching-exec-card is-slate">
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
                        {num("missing") > 0 && (
                          <span className="teaching-badge is-warn">
                            {fmt("missing")}{" "}
                            {t("رسوم غير موثقة", "unverified fees")}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="teaching-badge is-good">
                        {t("لا توجد مراجعات معلقة", "All checks clear")}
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
                              {cluster.links.map(([targetTab, arLbl, enLbl]) => (
                                <Link
                                  key={targetTab}
                                  className="teaching-mini-link"
                                  href={href(targetTab)}
                                >
                                  {t(arLbl, enLbl)} ←
                                </Link>
                              ))}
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
            <span className="filter-open-label">{t("فتح الفلاتر", "Open filters")}</span>
            <span className="filter-close-label">{t("إغلاق الفلاتر", "Close filters")}</span>
          </span>
        </summary>

        <div className="teaching-filter-body">
          <form className="filters" action={path}>
            <input type="hidden" name="tab" value={tab} />
            <input type="hidden" name="lang" value={l} />
            {tab==="people"&&<label>{t("الملف العام","Public profile")}
              <select name="publication" defaultValue={filters.publication}>
                <option value="">{t("الكل","All")}</option>
                <option value="live">{t("منشور","Live")}</option>
                <option value="private">{t("خاص","Private")}</option>
                <option value="featured">{t("مميز","Featured")}</option>
                {Object.entries(statuses).map(([v,label])=><option key={v} value={v}>{label[l==="ar"?0:1]}</option>)}
              </select></label>}
            {admin &&
              input(
                "teacher",
                t("رقم المحاضر", "Instructor ID"),
                filters.teacher,
                "number",
                false,
              )}
            {input(
              "course",
              t("رقم الكورس", "Course ID"),
              filters.course,
              "number",
              false,
            )}
            {input(
              "period",
              t("الشهر · القاهرة", "Month · Cairo"),
              filters.period,
              "month",
              false,
            )}
            {[
              "people",
              "courses",
              "sales",
              "attribution",
              "promos",
              "reconcile",
              "audit",
              "legacy",
            ].includes(tab) &&
              input("search", t("بحث", "Search"), filters.search, "search", false)}
            {["people", "requests", "sales", "students"].includes(tab) &&
              input("status", t("الحالة", "Status"), filters.status, "text", false)}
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
                أرقام الأسعار والمبالغ داخل تفاصيل الطلب بالقرش. نسب الخصم بنقاط
                الأساس، ١٠٠ نقطة تعادل ١٪.
              </p>
            )}
            {tab === "lines" && (
              <p>
                التوزيع بحسب صافي التحصيل المؤهل قبل الرسوم. تفاصيل التوزيع بالقرش،
                والقيود السالبة تسويات لاحقة.
              </p>
            )}
          </details>
        </div>
      </details>

      {/* Organized Actions Workbench */}
      {(tabActionPanel || courseCommercialPanel) && (
        <section className="teaching-workbench">
          <div className="teaching-workbench-head">
            <h2>{t("الإجراءات والعمليات", "Actions & Controls")}</h2>
            <small>
              {t("اضغط على أي إجراء لفتح النموذج الخاص به", "Select an action below to expand its form")}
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
              {t(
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
                {t("ربح المنصة", "Platform profit")}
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
              {["due", "profit"].map((k) => (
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
                              Math.abs(Number(r.profit || 0)),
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

        <Table
          headers={[
            ...(extra ? [t("الإجراءات", "Actions")] : []),
            ...columns.map(title),
          ]}
          empty={t("لا توجد نتائج", "No records")}
          rows={rows.map((r) => [
            ...(extra ? [actions(r)] : []),
            ...columns.map((k) => render(k, r)),
          ])}
        />

        <div className="teaching-footer-bar">
          <div className="campus-pager" style={{ marginBlock: 0 }}>
            {page > 1 && (
              <Link href={href(tab, { ...filters, page: String(page - 1) })}>
                السابق
              </Link>
            )}
            <span style={{ fontSize: 13, fontWeight: 800, color: "#52647c" }}>
              {t("صفحة", "Page")} {page}
            </span>
            {rows.length === size && (
              <Link href={href(tab, { ...filters, page: String(page + 1) })}>
                التالي
              </Link>
            )}
          </div>
          <Action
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
