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
  Sections,
  type Query,
} from "../campus/ui";
import { ProgramError } from "../campus/rules";
import "./portal.css";

const shared = [
  ["overview", "نظرة عامة", "Overview"],
  ["courses", "الكورسات", "Courses"],
  ["requests", "الموافقات", "Approvals"],
  ["students", "الطلاب", "Students"],
  ["cash", "حركة التحصيل والاسترداد", "Cash movements"],
  ["sales", "المبيعات", "Sales"],
  ["promos", "الخصومات", "Promos"],
  ["attribution", "أداء الأكواد والسفراء", "Attribution"],
  ["lines", "المستحقات والخصومات", "Statements"],
  ["wallet", "المحفظة", "Wallet"],
  ["payouts", "التحويلات", "Payouts"],
  ["terms", "الاتفاقات", "Agreements"],
];
const management = [
  ["people", "المحاضرون", "Instructors"],
  ["legacy", "تعيين الملكية", "Legacy mapping"],
  ["reconcile", "مطابقة الإيصالات", "Reconciliation"],
  ["fees", "رسوم الدفع", "Fees"],
  ["expenses", "المصروفات", "Expenses"],
  ["closing", "الإقفال", "Settlement"],
  ["audit", "السجل", "Audit"],
];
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
    tabs = admin ? [...shared, ...management] : shared;
  const tab = tabs.find((x) => x[0] === q.tab)?.[0] || "overview";
  const filters = Object.fromEntries(
    ["teacher", "course", "period", "page", "search", "status", "lang"].map(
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
        </section>
      );
    return (
      <section role="alert">
        {e instanceof ProgramError ? e.message : "تعذر تحميل البيانات"} ·{" "}
        <Link href={path}>إعادة المحاولة</Link>
      </section>
    );
  }
  const rows: Row[] = data.rows;
  const columns = Object.keys(rows[0] || {});
  const edit = rows[0];
  const render = (key: string, r: Row) => {
    const value = display(key, r[key]);
    if (r[key] != null && (key === "course" || (key === "teacher" && admin)))
      return <Link href={href("sales", { [key]: value })}>{value}</Link>;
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
        <Link href={href("overview", { teacher: String(r.id), course: "" })}>
          ملف المحاضر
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
  return (
    <section
      className="campus-admin teaching"
      dir={l === "ar" ? "rtl" : "ltr"}
      lang={l}
    >
      <div className="campus-actions">
        <h1>
          {admin
            ? t("المحاضرون والتسويات", "Instructor finance")
            : t("مساحة المحاضر", "Instructor studio")}
        </h1>
        <Link href={href(tab, { lang: l === "ar" ? "en" : "ar" })}>
          {t("English", "العربية")}
        </Link>
        {admin && (
          <>
            <Link href="/instructor">مساحة المحاضر</Link>
            <Link href="/control/ambassadors?tab=orders">
              السفراء والإيصالات
            </Link>
          </>
        )}
      </div>
      <Sections tabs={tabs} tab={tab} l={l} href={(key) => href(key)} />
      <form className="filters" action={path}>
        <input type="hidden" name="tab" value={tab} />
        <input type="hidden" name="lang" value={l} />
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
        <button className="campus-btn">{t("تطبيق", "Apply")}</button>
        <Link href={path + "?tab=" + tab}>{t("مسح", "Clear")}</Link>
      </form>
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
      {data.summary && (
        <Metrics
          items={Object.entries(data.summary).map(([k, v]) => [
            title(k),
            display(k, k === "estimate" ? v : (v ?? 0)),
          ])}
        />
      )}
      {admin
        ? controls(tab)
        : tab === "terms"
          ? controls(tab, data.me)
          : tab === "courses"
            ? filters.course && edit
              ? editor(edit, data.lessons)
              : editor()
            : null}
      {admin &&
        tab === "courses" &&
        filters.course &&
        edit &&
        commercial(edit, true)}
      {tab === "lines" && (
        <p>
          التوزيع بحسب صافي التحصيل المؤهل قبل الرسوم. تفاصيل التوزيع بالقرش،
          والقيود السالبة تسويات لاحقة.
        </p>
      )}
      {tab === "overview" && rows.length > 0 && (
        <figure className="trend">
          <figcaption>
            {t(
              "المحصّل والربح قبل الضريبة · حسب الشهر",
              "Collections and profit before tax · monthly",
            )}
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
                          ? "#a83434"
                          : k === "due"
                            ? "#133e70"
                            : "#c86800",
                    }}
                  />
                </div>
              ))}
            </div>
          ))}
        </figure>
      )}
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
      <div className="campus-pager">
        {page > 1 && (
          <Link href={href(tab, { ...filters, page: String(page - 1) })}>
            السابق
          </Link>
        )}{" "}
        {page}
        {rows.length === size && (
          <Link href={href(tab, { ...filters, page: String(page + 1) })}>
            التالي
          </Link>
        )}
        <Action
          admin={admin}
          open
          action="export"
          hidden={{ ...filters, tab }}
          title={t("تنزيل الصفحة · JSON بالقرش", "Download JSON · piastres")}
        />
      </div>
    </section>
  );
}
