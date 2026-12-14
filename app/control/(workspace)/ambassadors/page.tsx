import { label as localize } from "@/app/campus/labels";
import Link from "next/link";
import { getClient } from "@/db";
import { platformManagers, requireControlAdmin } from "../../control-access";
import { ActionForm } from "@/app/campus/form";
import {
  Metrics,
  Sections,
  Table,
  language,
  translate,
  amount,
  type Query,
} from "@/app/campus/ui";
import { defaultTiers, levels, type Tiers } from "@/app/campus/rules";
import type { ReactNode } from "react";
const modules = [
  ["overview", "نظرة عامة", "Overview"],
  ["people", "الطلبات والسفراء", "Applications & ambassadors"],
  ["orders", "السداد والاسترداد", "Orders & refunds"],
  ["wallet", "المحفظة والسحب", "Wallet & withdrawals"],
  ["policy", "سياسات البرنامج", "Policies & semesters"],
  ["resources", "المواد والمكافآت", "Resources & rewards"],
];
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  await requireControlAdmin(platformManagers);
  const q = await searchParams,
    l = language(q),
    en = l === "en",
    t = translate(l),
    db = getClient(),
    fmt = (v: number | string) => amount(v, l);
  const tab = String(q.tab ?? "overview"),
    page = Math.min(100000, Math.max(1, Math.floor(Number(q.page) || 1))),
    offset = (page - 1) * 25,
    empty = t("لا توجد سجلات.", "No records.");
  const term = typeof q.search === "string" ? q.search.slice(0, 100) : "",
    like = "%" + term + "%",
    base = "/control/ambassadors?lang=" + l + "&tab=",
    query = base + tab + "&search=" + encodeURIComponent(term);
  function input(
    name: string,
    label: string,
    value: string | number = "",
    type = "text",
    required = true,
  ) {
    return (
      <label key={name}>
        {label}
        <input
          name={name}
          type={type}
          required={required}
          defaultValue={value}
          step={type === "number" ? "any" : undefined}
        />
      </label>
    );
  }
  function check(name: string, label: string, on = false) {
    return (
      <label key={name}>
        <input type="checkbox" name={name} value="yes" defaultChecked={on} />
        {label}
      </label>
    );
  }
  function select(name: string, label: string, opts: string[], v = opts[0]) {
    return (
      <label>
        {label}
        <select name={name} defaultValue={v}>
          {opts.map((k) => (
            <option key={k} value={k}>
              {localize(k, en)}
            </option>
          ))}
        </select>
      </label>
    );
  }
  function form(
    action: string,
    title: string,
    children: ReactNode,
    hidden: Record<string, string | number> = {},
    danger = false,
  ) {
    return (
      <details>
        <summary>{title}</summary>
        <ActionForm
          admin
          action={action}
          hidden={hidden}
          label={title}
          en={en}
          confirmation={
            danger
              ? t(
                  "راجع البيانات. تأكيد تنفيذ هذا الإجراء؟",
                  "Review the values. Confirm this action?",
                )
              : undefined
          }
        >
          {children}
        </ActionForm>
      </details>
    );
  }
  function pages(n: number) {
    return (
      <nav className="campus-pager">
        {page > 1 && (
          <Link href={query + "&page=" + (page - 1)}>
            {t("السابق", "Previous")}
          </Link>
        )}
        {n > 25 && (
          <Link href={query + "&page=" + (page + 1)}>
            {t("التالي", "Next")}
          </Link>
        )}
      </nav>
    );
  }
  const reference = input(
    "reference",
    t("مرجع العملية الفعلي", "External transaction reference"),
  );
  const sumField = input(
    "amount",
    t("المبلغ بالجنيه", "Amount received or returned (EGP)"),
    "",
    "number",
  );
  const idField = (label: string) => input("id", label, "", "number");
  let content;
  if (tab === "people") {
    const [apps, profiles, directory] = await Promise.all([
      db`select a.*,s.full_name,s.email from campus_applications a join students s on s.id=a.student_id where s.full_name ilike ${like} or s.email ilike ${like} order by a.created_at desc limit 26 offset ${offset}`,
      db`select p.*,p.expires::date::text as expiry_date,s.full_name,array(select course_id from campus_code_courses where ambassador_id=p.student_id) courses,(select count(*) from campus_orders where ambassador_id=p.student_id and verified is not null and refunded<due) sales from campus_profiles p join students s on s.id=p.student_id where s.full_name ilike ${like} or p.code ilike ${like} order by student_id desc limit 26 offset ${offset}`,
      db`select * from campus_universities order by name limit 26 offset ${offset}`,
    ]);
    content = (
      <>
        {form(
          "invite",
          t("إنشاء دعوة خاصة بالبريد", "Generate an email-bound invitation"),
          input("email", t("البريد المسجل", "Student email"), "", "email"),
        )}
        <h2>{t("طلبات الانضمام", "Applications")}</h2>
        {!apps.length && <p>{empty}</p>}
        {apps.slice(0, 25).map((a) => (
          <details key={a.student_id}>
            <summary>
              {a.full_name} · {localize(a.status, en)}
            </summary>
            <p>{a.email}</p>
            <dl>
              {Object.entries(a.details).map(([k, v]) => (
                <div key={k}>
                  <dt>{localize(k, en)}</dt>
                  <dd>{String(v)}</dd>
                </div>
              ))}
            </dl>
            {!["approved", "rejected"].includes(a.status) &&
              form(
                "review",
                t("تحديث حالة الطلب", "Review application"),
                select("status", t("الحالة الجديدة", "New status"), [
                  "review",
                  "approved",
                  "waitlisted",
                  "rejected",
                ]),
                { id: a.student_id },
              )}
          </details>
        ))}
        <h2>{t("السفراء والأكواد", "Ambassadors and codes")}</h2>
        {profiles.slice(0, 25).map((p) => (
          <article key={p.student_id}>
            <h3>
              #{p.student_id} · {p.full_name} · {p.sales} {t("مبيعات", "sales")}
            </h3>
            {form(
              "profile",
              p.code + " · " + localize(p.status, en),
              <>
                {input("code", t("كود الترويج", "Promo code"), p.code)}
                {select(
                  "status",
                  t("الحالة", "Status"),
                  ["active", "suspended", "inactive"],
                  p.status,
                )}
                {input("university", t("الجامعة", "University"), p.university)}
                {check(
                  "leader",
                  t("قائد الجامعة", "University leader"),
                  p.leader,
                )}
                {check("enabled", t("تفعيل الكود", "Code enabled"), p.enabled)}
                {check(
                  "universityOnly",
                  t("لطلاب نفس الجامعة فقط", "Same university only"),
                  p.university_only,
                )}
                {input(
                  "discount",
                  t("خصم مخصص % (اختياري)", "Discount override % (optional)"),
                  p.discount == null ? "" : p.discount / 100,
                  "number",
                  false,
                )}
                {input(
                  "rate",
                  t(
                    "عمولة مخصصة % (اختياري)",
                    "Commission agreement % (optional)",
                  ),
                  p.custom_rate == null ? "" : p.custom_rate / 100,
                  "number",
                  false,
                )}
                {input(
                  "limit",
                  t("الحد الأقصى للاستخدام", "Usage limit"),
                  p.usage_limit ?? "",
                  "number",
                  false,
                )}
                {input(
                  "expires",
                  t("تاريخ انتهاء الكود", "Expiry date"),
                  p.expiry_date ?? "",
                  "date",
                  false,
                )}
                {input(
                  "courses",
                  t(
                    "أرقام الكورسات المؤهلة مفصولة بفاصلة (فارغ للكل)",
                    "Eligible course IDs, comma separated (blank for all)",
                  ),
                  p.courses.join(","),
                  "text",
                  false,
                )}
              </>,
              { id: p.student_id },
              true,
            )}
          </article>
        ))}
        {form(
          "university",
          t("إضافة أو تعديل جامعة وكلياتها", "Save university and faculties"),
          <>
            {input("name", t("اسم الجامعة", "University name"))}
            {input(
              "faculties",
              t("الكليات مفصولة بفاصلة", "Faculties, comma separated"),
            )}
          </>,
        )}
        <details>
          <summary>
            {t("دليل الجامعات المسجلة", "Registered universities")} (
            {Math.min(25, directory.length)})
          </summary>
          <Table
            headers={[t("الجامعة", "University"), t("الكليات", "Faculties")]}
            rows={directory
              .slice(0, 25)
              .map((r) => [r.name, r.faculties.join(", ")])}
            empty={empty}
          />
        </details>
        {pages(Math.max(apps.length, profiles.length, directory.length))}
      </>
    );
  } else if (tab === "orders") {
    const rows =
      await db`select o.*,o.expires<=clock_timestamp() expired,c.title,s.full_name,coalesce(o.promo_code,p.code) as code from campus_orders o join courses c on c.id=o.course_id join students s on s.id=o.student_id left join campus_profiles p on p.student_id=o.ambassador_id where s.full_name ilike ${like} or o.id::text=${term} or o.promo_code ilike ${like} or c.title ilike ${like} or p.code ilike ${like} order by o.id desc limit 26 offset ${offset}`;
    content = (
      <>
        <p>
          {t(
            "طابق الإيصال مع سجل الأموال الواردة قبل تفعيل الكورس.",
            "Match the receipt to funds actually received before activating a course.",
          )}
        </p>
        <Table
          headers={[
            "#",
            t("الطالب والكورس", "Student / course"),
            t("الكود", "Code"),
            t("المستحق", "Due"),
            t("تم رده", "Refunded"),
            t("العمولة المبدئية", "Original commission"),
            t("الحالة والإجراء", "Status & action"),
          ]}
          rows={rows.slice(0, 25).map((r) => [
            r.id,
            r.full_name + " · " + r.title,
            r.code ?? "—",
            fmt(r.due),
            fmt(r.refunded),
            fmt(r.commission),
            <div key={r.id}>
              {r.status==="pending"&&r.expired?t("منتهي","Expired"):localize(r.status, en)}
              {r.status==="pending"&&<p>{t("انتهاء الطلب بتوقيت القاهرة","Expires (Cairo)")} {new Date(r.expires).toLocaleString(en?"en-GB":"ar-EG",{timeZone:"Africa/Cairo"})}</p>}
              {r.status === "pending" &&
                form(
                  "voidOrder",
                  t("إلغاء طلب غير مسدد", "Cancel unpaid order"),
                  null,
                  { id: r.id },
                  true,
                )}
              {r.status === "pending" && !r.expired
                ? form(
                    "confirm",
                    t("تأكيد استلام السداد", "Verify received payment"),
                    <>
                      {sumField}
                      {reference}
                    </>,
                    { id: r.id },
                    true,
                  )
                : r.verified && r.refunded < r.due
                  ? form(
                      "refund",
                      t("تسجيل مبلغ مُسترد", "Record refund"),
                      <>
                        {sumField}
                        {reference}
                      </>,
                      { id: r.id },
                      true,
                    )
                  : null}
            </div>,
          ])}
          empty={empty}
        />
        {pages(rows.length)}
        <a href={"/api/campus/report?scope=admin&page=" + page}>
          {t("تصدير المبيعات المؤكدة CSV", "Export verified sales as CSV")}
        </a>
      </>
    );
  } else if (tab === "wallet") {
    const [rows, entries] = await Promise.all([
      db`select w.id,w.ambassador_id,w.method,w.mask,w.status,w.amount,w.reference,w.proof,p.code from campus_withdrawals w join campus_profiles p on p.student_id=w.ambassador_id where p.code ilike ${like} or w.id::text=${term} order by w.id desc limit 26 offset ${offset}`,
      db`select l.*,p.code from campus_ledger l join campus_profiles p on p.student_id=l.ambassador_id where p.code ilike ${like} order by l.id desc limit 26 offset ${offset}`,
    ]);
    content = (
      <>
        {form(
          "adjust",
          t("تسوية مالية", "Post a wallet adjustment"),
          <>
            {idField(t("رقم السفير", "Ambassador ID"))}
            {sumField}
            {select("direction", t("نوع القيد", "Direction"), [
              "credit",
              "debit",
            ])}
          </>,
          {},
          true,
        )}
        <Table
          headers={[
            "#",
            t("السفير", "Ambassador"),
            t("المبلغ", "Amount"),
            t("طريقة السحب", "Destination"),
            t("الحالة", "Status"),
            t("معالجة", "Review"),
          ]}
          rows={rows.slice(0, 25).map((w) => [
            w.id,
            w.code,
            fmt(w.amount),
            w.method + " " + w.mask,
            localize(w.status, en),
            <div key={w.id}>
              {form(
                "destination",
                t("عرض وجهة التحويل", "Reveal destination"),
                null,
                { id: w.id },
                true,
              )}
              {["pending", "approved", "processing"].includes(w.status) &&
                form(
                  "withdrawal",
                  t("تحديث الطلب", "Update withdrawal"),
                  <>
                    {select(
                      "status",
                      t("الحالة التالية", "Next status"),
                      w.status === "pending"
                        ? ["approved", "rejected"]
                        : w.status === "approved"
                          ? ["processing", "rejected"]
                          : ["paid", "rejected"],
                    )}
                    {w.status === "processing" && (
                      <>
                        {input(
                          "reference",
                          t(
                            "مرجع التحويل عند الدفع",
                            "Payout reference when paid",
                          ),
                          "",
                          "text",
                          false,
                        )}
                        {input(
                          "proof",
                          t(
                            "مرجع مستند إثبات الدفع أو رابطه الخاص",
                            "Private proof document reference or URL",
                          ),
                          "",
                          "text",
                          false,
                        )}
                      </>
                    )}
                  </>,
                  { id: w.id },
                  true,
                )}
              {w.reference} {w.proof}
            </div>,
          ])}
          empty={empty}
        />
        <h2>{t("دفتر المعاملات", "Wallet ledger")}</h2>
        <a href="/api/campus/report?scope=admin&type=ledger">
          {t("تصدير الدفتر CSV", "Export ledger as CSV")}
        </a>
        <Table
          headers={[
            "#",
            t("الكود", "Code"),
            t("العملية", "Event"),
            t("معلق", "Pending"),
            t("متاح", "Available"),
            t("محجوز", "Reserved"),
            t("مسحوب", "Withdrawn"),
          ]}
          rows={entries.slice(0, 25).map((r) => [
            r.id,
            r.code,
            localize(r.kind, en),
            fmt(r.pending),
            fmt(r.available),
            fmt(r.reserved),
            fmt(r.withdrawn),
          ])}
          empty={empty}
        />
        {pages(Math.max(rows.length, entries.length))}
      </>
    );
  } else if (tab === "policy") {
    const [[k], terms, courses] = await Promise.all([
      db`select * from campus_settings`,
      db`select *, starts::date::text as start_date,ends::date::text as end_date from campus_semesters order by starts desc limit 26 offset ${offset}`,
      db`select id,title from courses order by id limit 26 offset ${offset}`,
    ]);
    function semesterForm(s?: (typeof terms)[number]) {
      const tiers: Tiers = s?.tiers ?? defaultTiers;
      return form(
        "semester",
        s
          ? "#" + s.id + " · " + s.name + (s.active ? " ✓" : "")
          : t("فصل دراسي جديد", "New semester"),
        <>
          {input("name", t("اسم الفصل", "Semester name"), s?.name ?? "")}
          {input(
            "start",
            t("تاريخ البدء", "Start date"),
            s?.start_date ?? "",
            "date",
          )}
          {input(
            "end",
            t("تاريخ النهاية (غير شامل)", "End date (exclusive)"),
            s?.end_date ?? "",
            "date",
          )}
          {check(
            "active",
            t("الفصل النشط للبرنامج", "Active program semester"),
            s?.active,
          )}
          {tiers.map(([n, r], i) => (
            <div className="campus-grid" key={i}>
              {i > 0 &&
                input(
                  ["", "silver", "gold", "diamond"][i],
                  levels[i] + " · " + t("أول مبيعة", "Starting sale"),
                  n,
                  "number",
                )}
              {input("rate" + i, levels[i] + " %", r / 100, "number")}
            </div>
          ))}
        </>,
        s ? { id: s.id } : {},
        true,
      );
    }
    content = (
      <>
        {form(
          "policy",
          t("الأسعار وسياسة الصرف", "Pricing & payout policy"),
          <>
            {input(
              "price",
              t("سعر الفصل التقديري بالجنيه", "Semester estimate price (EGP)"),
              k.price / 100,
              "number",
            )}
            {input(
              "discount",
              t("الخصم الافتراضي %", "Default discount %"),
              k.discount / 100,
              "number",
            )}
            {input(
              "days",
              t("أيام الإحالة", "Attribution days"),
              k.attribution_days,
              "number",
            )}
            {input(
              "hold",
              t("أيام تعليق العمولة", "Commission hold days"),
              k.hold_days,
              "number",
            )}
            {input(
              "minimum",
              t("الحد الأدنى للسحب بالجنيه", "Minimum payout (EGP)"),
              k.minimum / 100,
              "number",
            )}
            {input(
              "schedule",
              t("دورة الصرف بالأيام", "Payout cycle days"),
              k.schedule_days,
              "number",
            )}
            {input(
              "threshold",
              t("عدد المبيعات للشهادة", "Certificate sale threshold"),
              k.certificate_sales,
              "number",
            )}
            {check(
              "bank",
              t("تفعيل التحويل البنكي", "Enable bank transfers"),
              k.bank,
            )}
          </>,
          {},
          true,
        )}
        {semesterForm()}
        {terms.slice(0, 25).map((s) => (
          <div key={s.id}>{semesterForm(s)}</div>
        ))}
        <h2>{t("دليل أرقام الكورسات", "Course ID directory")}</h2>
        <Table
          headers={["#", t("الكورس", "Course")]}
          rows={courses.slice(0, 25).map((c) => [c.id, c.title])}
          empty={empty}
        />
        {pages(Math.max(terms.length, courses.length))}
      </>
    );
  } else if (tab === "resources") {
    const [assets, rewards, certs, outstanding] = await Promise.all([
      db`select * from campus_assets where title ilike ${like} order by id desc limit 26 offset ${offset}`,
      db`select * from campus_rewards order by id desc limit 26 offset ${offset}`,
      db`select * from campus_certificates order by created_at desc limit 26 offset ${offset}`,
      db`select a.id,a.title,a.bonus,a.promote,p.code from campus_awards a join campus_profiles p on p.student_id=a.ambassador_id
        where a.fulfilled is null and (a.bonus>0 or a.promote) order by a.id limit 26 offset ${offset}`,
    ]);
    function asset(a?: (typeof assets)[number]) {
      return form(
        "asset",
        a ? a.title : t("مادة تسويقية جديدة", "New marketing resource"),
        <>
          {input("title", t("العنوان", "Title"), a?.title ?? "")}
          {select(
            "category",
            t("الفئة", "Category"),
            [
              "poster",
              "social",
              "story",
              "whatsapp",
              "video",
              "description",
              "campaign",
              "branding",
            ],
            a?.category,
          )}
          {input(
            "url",
            t("رابط الملف أو الفيديو", "Asset or video URL"),
            a?.url ?? "",
            "text",
            false,
          )}
          <label>
            {t("رفع صورة حتى ٣٥٠ كيلوبايت", "Upload image up to 350 KB")}
            <input
              type="file"
              accept="image/jpeg,image/webp,image/png"
              name="upload"
            />
          </label>
          <label>
            {t(
              "النص الترويجي (استخدم {code} و {link})",
              "Promotional text (use {code} and {link})",
            )}
            <textarea
              name="body"
              maxLength={3000}
              defaultValue={a?.body ?? ""}
            />
          </label>
          {input(
            "course",
            t("رقم الكورس (اختياري)", "Course ID (optional)"),
            a?.course_id ?? "",
            "number",
            false,
          )}
          {check("published", t("منشور", "Published"), a?.published ?? true)}
        </>,
        a ? { id: a.id } : {},
      );
    }
    function reward(r?: (typeof rewards)[number]) {
      return form(
        "reward",
        r ? r.title : t("مكافأة جديدة", "New milestone reward"),
        <>
          {input("title", t("المكافأة", "Reward"), r?.title ?? "")}
          {input(
            "threshold",
            t("المبيعات المطلوبة", "Required sales"),
            r?.threshold ?? 10,
            "number",
          )}
          {input(
            "course",
            t("رقم الكورس المجاني (اختياري)", "Free course ID (optional)"),
            r?.course_id ?? "",
            "number",
            false,
          )}
          {input(
            "bonus",
            t("مكافأة مالية بالجنيه", "Performance bonus (EGP)"),
            (r?.bonus ?? 0) / 100,
            "number",
          )}
          {check(
            "promote",
            t(
              "ترشيح السفير لقيادة الجامعة",
              "Qualify for university leadership",
            ),
            r?.promote,
          )}
          {check("active", t("نشط", "Active"), r?.active ?? true)}
        </>,
        r ? { id: r.id } : {},
      );
    }
    const target = (
      <>
        {idField(t("رقم السفير", "Ambassador ID"))}
        {input("semester", t("رقم الفصل", "Semester ID"), "", "number")}
      </>
    );
    content = (
      <>
        {asset()}
        {assets.slice(0, 25).map((a) => (
          <div key={a.id}>
            {asset(a)}
            {form(
              "removeAsset",
              t("إزالة", "Remove") + " · " + a.title,
              null,
              { id: a.id },
              true,
            )}
          </div>
        ))}
        {reward()}
        {outstanding.slice(0, 25).map((a) => (
          <div key={a.id}>
            {form(
              "fulfill",
              a.code +
                " · " +
                a.title +
                " · " +
                t("تنفيذ المكافأة", "Fulfill reward"),
              <p>
                {fmt(a.bonus)}{" "}
                {a.promote
                  ? t(
                      "وترقية إلى قائد جامعة",
                      "and university leader promotion",
                    )
                  : ""}
              </p>,
              { id: a.id },
              true,
            )}
          </div>
        ))}
        {rewards.slice(0, 25).map((r) => (
          <div key={r.id}>{reward(r)}</div>
        ))}
        {form(
          "award",
          t("تسجيل إنجاز", "Grant a distinction"),
          <>
            {target}
            {select("title", t("الإنجاز", "Award"), [
              "Campus Champion",
              "Founding Ambassador",
              "Top Performer",
            ])}
          </>,
        )}
        {form(
          "certificate",
          t("إصدار أو تجديد شهادة", "Issue or regenerate a certificate"),
          target,
          {},
          true,
        )}
        {certs.slice(0, 25).map((c) => (
          <div key={c.id}>
            <Link href={"/ambassadors/verify/" + c.id}>
              {c.name} · {c.period}
            </Link>
            {!c.revoked &&
              form(
                "revoke",
                t("إلغاء الشهادة", "Revoke certificate"),
                null,
                { id: c.id },
                true,
              )}
          </div>
        ))}
        {pages(
          Math.max(
            assets.length,
            rewards.length,
            certs.length,
            outstanding.length,
          ),
        )}
      </>
    );
  } else {
    const [[k], [v], [w], universities, flags] = await Promise.all([
      db`select count(*) total,count(*) filter(where status='active') active,(select count(*) from campus_applications where status in ('submitted','review','waitlisted')) applications from campus_profiles`,
      db`select count(*) filter(where refunded<due) sales,coalesce(sum(due-refunded),0) revenue,coalesce(sum(commission-round(commission::numeric*refunded/due)),0) commissions from campus_orders where verified is not null and ambassador_id is not null`,
      db`select coalesce(sum(greatest(unpaid,0)),0) liability,coalesce(sum(paid),0) paid from (select sum(pending+available::bigint+reserved) unpaid,sum(withdrawn) paid from campus_ledger group by ambassador_id) totals`,
      db`select p.university,count(o.id) sales from campus_profiles p left join campus_orders o on o.ambassador_id=p.student_id and o.verified is not null and o.refunded<o.due group by p.university order by sales desc limit 25`,
      db`select p.code,count(*) clicks from campus_clicks c join campus_profiles p on p.student_id=c.ambassador_id where c.created_at>now()-interval '1 hour' group by p.code having count(*)>=50 order by clicks desc limit 25`,
    ]);
    content = (
      <>
        <Metrics
          items={[
            [t("السفراء", "Ambassadors"), k.total],
            [t("نشطون", "Active ambassadors"), k.active],
            [t("طلبات قيد المراجعة", "Open applications"), k.applications],
            [t("المبيعات المؤكدة", "Confirmed sales"), v.sales],
            [t("إيراد الإحالات", "Referral revenue"), fmt(v.revenue)],
            [t("العمولات", "Net commissions"), fmt(v.commissions)],
            [
              t("التزامات المحفظة", "Outstanding wallet liability"),
              fmt(w.liability),
            ],
            [t("إجمالي المدفوع", "Paid out"), fmt(w.paid)],
            [
              t("صافي إيراد الأكاديمية", "Revenue after commission"),
              fmt(Number(v.revenue) - Number(v.commissions)),
            ],
          ]}
        />
        <h2>{t("أداء الجامعات", "Campus performance")}</h2>
        <Table
          headers={[t("الجامعة", "University"), t("المبيعات", "Sales")]}
          rows={universities.map((r) => [r.university, r.sales])}
          empty={empty}
        />
        <h2>{t("نقرات تستدعي المراجعة", "Click spikes for review")}</h2>
        <Table
          headers={[
            t("الكود", "Code"),
            t("النقرات خلال ساعة", "Clicks in one hour"),
          ]}
          rows={flags.map((r) => [r.code, r.clicks])}
          empty={empty}
        />
        <Link href="/control/audit">
          {t("سجل الإجراءات الإدارية", "Administrative audit log")}
        </Link>
      </>
    );
  }
  return (
    <section className="campus-admin" dir={en ? "ltr" : "rtl"} lang={l}>
      <header className="control-page-header">
        <div>
          <span>{t("إدارة برنامج السفراء", "Campus Ambassador Operations")}</span>
          <h1>{t("برنامج السفراء", "Campus ambassadors")}</h1>
          <p>
            {t(
              "تابع السفراء النشطين، الإيصالات، العمولات، طلبات السحب، وسياسات الفصول الدراسية.",
              "Manage active ambassadors, payment reconciliation, wallets, and semester policies.",
            )}
          </p>
        </div>
        <div className="control-page-actions">
          <Link
            className="control-secondary-action"
            href={"/control/ambassadors?tab=" + tab + "&lang=" + (en ? "ar" : "en")}
          >
            {en ? "العربية" : "English"}
          </Link>
          <Link
            className="control-primary-action"
            href="/control/ambassadors/applications"
          >
            {t("طلبات توظيف السفراء", "Recruitment Applications")}
          </Link>
        </div>
      </header>
      <Sections tabs={modules} tab={tab} href={(k) => base + k} l={l} />
      {["people", "orders", "wallet", "resources"].includes(tab) && (
        <form
          className="campus-actions"
          style={{
            background: "#ffffff",
            border: "1px solid #e3dfd4",
            borderRadius: 14,
            padding: "14px 16px",
            marginBottom: 18,
          }}
        >
          <input type="hidden" name="tab" value={tab} />
          <input type="hidden" name="lang" value={l} />
          <label style={{ flex: "1 1 240px" }}>
            {t("بحث", "Search")}
            <input name="search" defaultValue={term} />
          </label>
          <button className="campus-btn">{t("بحث", "Search")}</button>
        </form>
      )}
      {content}
    </section>
  );
}
