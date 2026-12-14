import { label as localize } from "@/app/campus/labels";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getClient } from "@/db";
import { getStudent } from "@/app/student-session";
import {
  Frame,
  TierBadge,
  language,
  localLink,
  translate,
  amount,
  Table,
  Metrics,
  Sections,
  type Query,
} from "@/app/campus/ui";
import { ActionForm, Copy } from "@/app/campus/form";
import { defaultTiers, tierIndex, type Tiers } from "@/app/campus/rules";
import { lockProfile, releaseDue, wallet } from "@/app/campus/finance";
import { filters, saleRows, salesScope } from "@/app/campus/reports";
import { SITE_URL, CONTACT_PHONE } from "@/app/seo";
import Share from "./share";
export const metadata = {
  robots: { index: false, follow: false },
  title: "مساحة السفير",
};
const tabs = [
  ["overview", "نظرة عامة", "Overview"],
  ["referrals", "روابط الإحالة", "Referrals & codes"],
  ["sales", "المبيعات", "Sales"],
  ["earnings", "الأرباح", "Earnings"],
  ["withdrawals", "السحب", "Withdrawals"],
  ["kit", "مواد التسويق", "Marketing kit"],
  ["board", "لوحة الترتيب", "Leaderboard"],
  ["awards", "الإنجازات", "Achievements"],
  ["notifications", "الإشعارات", "Notifications"],
  ["profile", "حسابي", "Profile & settings"],
  ["help", "الدعم", "Help & support"],
];
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const q = await searchParams,
    l = language(q),
    en = l === "en",
    t = translate(l),
    s = await getStudent(),
    path = "/ambassador/dashboard";
  if (!s) redirect("/signin?next=" + encodeURIComponent(localLink(path, l)));
  const id = s.id,
    db = getClient();
  const [profile] =
    await db`select *,expires<=now() expired,usage_limit<=(select count(*) from campus_orders where ambassador_id=${id} and (verified is not null or (status='pending' and expires>now()))) exhausted from campus_profiles where student_id=${id}`;
  if (!profile) redirect(localLink("/ambassadors/apply", l));
  if (profile.status !== "active")
    return (
      <Frame l={l} path={path}>
        <h1>{t("الحساب غير نشط", "Account inactive")}</h1>
        <p>
          {t(
            "تواصل مع إدارة البرنامج لمراجعة حسابك.",
            "Contact the program team about your account.",
          )}
        </p>
        <a href={"https://wa.me/" + CONTACT_PHONE.slice(1)}>WhatsApp</a>
      </Frame>
    );
  const current = tabs.find(([key]) => key === q.tab) ?? tabs[0],
    tab = current[0];
  const search = new URLSearchParams(
    Object.entries(q).filter(
      (v): v is [string, string] => typeof v[1] === "string",
    ),
  );
  let f: ReturnType<typeof filters>;
  try {
    f = filters(search);
  } catch {
    redirect(localLink(path + "?tab=" + tab, l));
  }
  const link = (tab: string) => localLink(path + "?tab=" + tab, l),
    fmt = (v: number | string) => amount(v, l),
    empty = t("لا توجد سجلات بعد.", "No records yet.");
  const date = (d: Date) =>
    d.toLocaleDateString(en ? "en-GB" : "ar-EG", { timeZone: "Africa/Cairo" });
  const [policy] = await db`select * from campus_settings`;
  const balance = await db.begin(async (tx) => {
    await lockProfile(tx, id, true);
    await releaseDue(tx, id);
    return wallet(tx, id);
  });
  const [semester] =
    await db`select * from campus_semesters where active and starts<=now() and ends>now()`;
  const courses = await db<
    { id: number; slug: string; title: string }[]
  >`select id,slug,title from courses where published and status='published' order by title`;
  const allowed = ["overview", "referrals", "kit"].includes(tab)
    ? await db`select course_id from campus_code_courses where ambassador_id=${id}`
    : [];
  const eligible = allowed.length
    ? courses.filter((c) => allowed.some((r) => r.course_id === c.id))
    : courses;
  const unavailable = !profile.enabled
    ? t("المشاركة متوقفة", "Sharing disabled")
    : profile.expired
      ? t("انتهت صلاحية الكود", "Code expired")
      : profile.exhausted
        ? t("اكتمل حد الاستخدام", "Usage limit reached")
        : !semester
          ? t("لا يوجد فصل نشط", "No active semester")
          : !eligible.length
            ? t("لا توجد كورسات متاحة للكود", "No eligible courses")
            : "";
  const sharing = unavailable ? (
    <p className="campus-empty">
      {unavailable} ·{" "}
      <Link href={link("help")}>{t("تواصل مع الدعم", "Contact support")}</Link>
    </p>
  ) : (
    <div className="campus-actions">
      <strong>
        {t("الكود نشط", "Code active")}{" "}
        {profile.university_only && profile.university}
      </strong>
      <Copy value={profile.code} label={profile.code} />
      <Link href={link("referrals")}>
        {t("اختيار كورس ومشاركة الرابط", "Choose a course and share")}
      </Link>
    </div>
  );
  const [counts] =
    await db`select count(*) filter(where refunded<due)::int sales,count(distinct click_id) filter(where refunded<due)::int converted,count(*) filter(where refunded<due and semester_id=${semester?.id ?? 0})::int term,
    (select count(*)::int from campus_clicks where ambassador_id=${id}) clicks from campus_orders where ambassador_id=${id} and verified is not null`;
  const tiers: Tiers = semester?.tiers ?? defaultTiers,
    idx = tierIndex(counts.term, tiers),
    next = tiers[idx + 1]?.[0];
  const offset = (f.page - 1) * 25,
    section = <h2>{t(current[1], current[2])}</h2>;
  function pager(length: number) {
    const url = (n: number) => {
      const a = new URLSearchParams(search);
      a.set("page", String(n));
      return path + "?" + a;
    };
    return (
      <nav className="campus-pager">
        {f.page > 1 && (
          <Link href={url(f.page - 1)}>{t("السابق", "Previous")}</Link>
        )}
        {length > 25 && (
          <Link href={url(f.page + 1)}>{t("التالي", "Next")}</Link>
        )}
      </nav>
    );
  }
  let content;
  if (tab === "overview") {
    const [trend, ledger, notices] = await Promise.all([
      db`select d::date::text as day,count(o.id) filter(where o.refunded<o.due)::int sales,
      coalesce(sum(o.commission-round(o.commission::numeric*o.refunded/o.due)),0)::bigint earned from generate_series(current_date-13,current_date,interval '1 day') d
      left join campus_orders o on o.verified>=d and o.verified<d+interval '1 day' and o.ambassador_id=${id} group by d order by d`,
      db`select kind,pending,available,reserved,withdrawn,created_at from campus_ledger where ambassador_id=${id} order by id desc limit 5`,
      db`select message from campus_notices where student_id=${id} order by id desc limit 4`,
    ]);
    content = (
      <>
        {sharing}
        <Metrics
          items={[
            [t("متاح", "Available"), fmt(balance.available)],
            [t("معلّق", "Pending"), fmt(balance.pending)],
            [t("مبيعات مؤكدة", "Confirmed sales"), counts.sales],
          ]}
        />
        <details>
          <summary>
            {t("تفاصيل الرصيد والتحويل", "Balance and conversion details")}
          </summary>
          <Metrics
            items={[
              [
                t("صافي الأرباح", "Net earnings"),
                fmt(
                  balance.available +
                    balance.pending +
                    balance.reserved +
                    balance.withdrawn,
                ),
              ],
              [t("محجوز للسحب", "Reserved"), fmt(balance.reserved)],
              [t("تم سحبه", "Withdrawn"), fmt(balance.withdrawn)],

              [t("نقرات الرابط", "Link clicks"), counts.clicks],
              [
                t("نسبة تحويل النقرات", "Click conversion"),
                counts.clicks
                  ? ((counts.converted * 100) / counts.clicks).toFixed(1) + "%"
                  : "—",
              ],
            ]}
          />
        </details>
        <section className="campus-card">
          <h2>
            <TierBadge index={idx} en={en} /> ·{" "}
            {(profile.custom_rate ?? tiers[idx][1]) / 100}%
          </h2>
          <p>
            {semester?.name ?? t("لا يوجد فصل نشط", "No active semester")} ·{" "}
            {counts.term} {t("مبيعات هذا الفصل", "semester sales")}
          </p>
          {next && (
            <>
              <progress
                value={counts.term}
                max={next}
                aria-label={t("تقدم المستوى", "Level progress")}
              />
              <p>
                {next - counts.term}{" "}
                {t("مبيعات للمستوى التالي", "sales to the next level")}
              </p>
            </>
          )}
          <div className="campus-actions">
            {balance.available >= policy.minimum && (
              <Link href={link("withdrawals")}>
                {t("طلب سحب", "Request payout")}
              </Link>
            )}
          </div>
        </section>
        <div className="campus-grid">
          {["sales", "earned"].map((metric) => (
            <article className="campus-card" key={metric}>
              <h3>
                {metric === "sales"
                  ? t("المبيعات اليومية", "Daily sales")
                  : t("العمولات اليومية", "Daily earnings")}
              </h3>
              <small>
                {trend[0]?.day} — {trend.at(-1)?.day}
              </small>
              <div className="campus-chart" aria-hidden="true">
                {trend.map((r) => (
                  <i
                    key={r.day}
                    title={r.day + " · " + r[metric]}
                    style={{
                      height:
                        Math.max(
                          1,
                          (Number(r[metric]) /
                            Math.max(
                              1,
                              ...trend.map((x) => Number(x[metric])),
                            )) *
                            100,
                        ) + "%",
                    }}
                  />
                ))}
              </div>
              <details>
                <summary>{t("عرض الأرقام", "View values")}</summary>
                {trend.map((r) => (
                  <p key={r.day}>
                    {r.day} · {metric === "earned" ? fmt(r.earned) : r.sales}
                  </p>
                ))}
              </details>
            </article>
          ))}
        </div>
        <h2>{t("آخر المعاملات", "Recent transactions")}</h2>
        <Table
          headers={[
            t("التاريخ", "Date"),
            t("البيان", "Event"),
            t("معلق", "Pending"),
            t("متاح", "Available"),
          ]}
          rows={ledger.map((r) => [
            date(r.created_at),
            localize(r.kind, en),
            fmt(r.pending),
            fmt(r.available),
          ])}
          empty={empty}
        />
        <h2>{t("آخر الإشعارات", "Recent notifications")}</h2>
        {notices.map((r, i) => (
          <p key={i}>{localize(r.message, en)}</p>
        ))}
        <details>
          <summary>{t("خطوات البداية", "Onboarding checklist")}</summary>
          <ol>
            <li>
              <Link href={link("profile")}>
                {t("راجع ملفك وخصوصيتك", "Review profile and privacy")}
              </Link>
            </li>
            <li>
              <Link href={link("kit")}>
                {t("استكشف المواد المعتمدة", "Explore approved materials")}
              </Link>
            </li>
            <li>
              <Link href={link("referrals")}>
                {t("راجع حالة الكود وروابطك", "Check code status and links")}
              </Link>
            </li>
          </ol>
        </details>
      </>
    );
  } else if (tab === "referrals") {
    content = (
      <>
        {unavailable ? (
          sharing
        ) : (
          <>
            <p>
              {t("الخصم", "Discount")} ·{" "}
              {(profile.discount ?? policy.discount) / 100}%{" "}
              {profile.university_only && profile.university}{" "}
              {profile.expires && date(profile.expires)}
            </p>
            <Share
              en={en}
              origin={SITE_URL}
              code={profile.code}
              courses={eligible}
            />
          </>
        )}
        <p>
          {counts.clicks} {t("نقرات", "clicks")} · {counts.sales}{" "}
          {t("مبيعات مؤكدة", "confirmed sales")}
        </p>
        <Link href={link("sales")}>
          {t("سجل استخدام الكود", "Code usage history")}
        </Link>
      </>
    );
  } else if (tab === "sales") {
    const [rows, semesters, groups, byCourse, comparison] = await Promise.all([
      saleRows(db, id, f, 26, 25),
      db`select id,name from campus_semesters order by starts desc`,
      db`select case when ${f.period}='semester' then s.name else to_char(date_trunc(${f.period === "semester" ? "day" : f.period},o.verified),'YYYY-MM-DD') end period,count(*) sales,sum(o.due-o.refunded) revenue from campus_orders o join campus_semesters s on s.id=o.semester_id where ${salesScope(db, id, f)} group by 1 order by 1 desc limit 25`,
      db`select c.title,count(*) sales,sum(o.due-o.refunded) revenue from campus_orders o join courses c on c.id=o.course_id where ${salesScope(db, id, f)} group by c.id order by revenue desc limit 25`,
      db`select count(*) filter(where verified>=now()-interval '30 days') recent,count(*) filter(where verified<now()-interval '30 days') previous from campus_orders where ambassador_id=${id} and verified>=now()-interval '60 days' and refunded<due`,
    ]);
    content = (
      <>
        {section}
        <details>
          <summary>
            {t("فلاتر المبيعات", "Sales filters")} ·{" "}
            {Array.from(search.entries())
              .filter(([k, v]) => !["tab", "lang", "page"].includes(k) && v)
              .map(([k, v]) => {
                if (k === "course")
                  return (
                    courses.find((c) => String(c.id) === v)?.title ?? `#${v}`
                  );
                if (k === "semester")
                  return (
                    semesters.find((s) => String(s.id) === v)?.name ?? `#${v}`
                  );
                if (k === "status" || k === "period") return localize(v, en);
                return v;
              })
              .join(" · ") || t("الكل", "All")}
          </summary>
          <form className="campus-grid">
            <input type="hidden" name="tab" value="sales" />
            <input type="hidden" name="lang" value={l} />
            {[
              ["from", t("من", "From")],
              ["to", t("إلى", "To")],
            ].map(([k, v]) => (
              <label key={k}>
                {v}
                <input
                  type="date"
                  name={k}
                  defaultValue={search.get(k) ?? ""}
                />
              </label>
            ))}
            {[
              [
                "course",
                t("الكورس", "Course"),
                courses.map((c) => [c.id, c.title]),
              ],
              [
                "semester",
                t("الفصل", "Semester"),
                semesters.map((c) => [c.id, c.name]),
              ],
              [
                "status",
                t("الحالة", "Status"),
                ["confirmed", "partial", "refunded"].map((x) => [
                  x,
                  localize(x, en),
                ]),
              ],
              [
                "period",
                t("التجميع", "Group by"),
                ["day", "week", "month", "semester"].map((x) => [
                  x,
                  localize(x, en),
                ]),
              ],
            ].map(([name, label, options]) => (
              <label key={String(name)}>
                {String(label)}
                <select
                  name={String(name)}
                  defaultValue={search.get(String(name)) ?? ""}
                >
                  {name !== "period" && (
                    <option value="">{t("الكل", "All")}</option>
                  )}
                  {(options as [string, string][]).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <button className="campus-btn">
              {t("تطبيق الفلاتر", "Apply filters")}
            </button>
          </form>
        </details>
        <p>
          {t("آخر ٣٠ يومًا", "Last 30 days")} · {comparison[0].recent} /{" "}
          {t("الثلاثون السابقة", "previous 30 days")} · {comparison[0].previous}
        </p>
        <Table
          headers={[
            "#",
            t("الكورس", "Course"),
            t("كود الإحالة", "Referral code"),
            t("الحالة", "Status"),
            t("صافي الإيراد", "Net revenue"),
            t("العمولة", "Net commission"),
            t("التاريخ", "Date"),
          ]}
          rows={rows
            .slice(0, 25)
            .map((r) => [
              r.id,
              r.title,
              r.promo_code ?? "—",
              localize(r.status, en),
              fmt(r.due - r.refunded),
              fmt(r.earned),
              date(r.verified),
            ])}
          empty={empty}
        />
        {pager(rows.length)}
        <a href={"/api/campus/report?" + search}>
          {t("تصدير النتائج CSV", "Export matching sales as CSV")}
        </a>
        <div className="campus-grid">
          {[
            [t("حسب الفترة", "By period"), groups],
            [t("حسب الكورس", "By course"), byCourse],
          ].map(([title, data]) => (
            <section key={String(title)}>
              <h3>{String(title)}</h3>
              <Table
                headers={[
                  "",
                  t("العمليات", "Purchases"),
                  t("صافي الإيراد", "Net revenue"),
                ]}
                rows={(data as typeof groups).map((r) => [
                  r.period ?? r.title,
                  r.sales,
                  fmt(r.revenue),
                ])}
                empty={empty}
              />
            </section>
          ))}
        </div>
      </>
    );
  } else if (tab === "earnings") {
    const rows =
      await db`select * from campus_ledger where ambassador_id=${id} order by id desc limit 26 offset ${offset}`;
    content = (
      <>
        {section}
        <Table
          headers={[
            t("التاريخ", "Date"),
            t("العملية", "Event"),
            t("الطلب", "Order"),
            t("معلق", "Pending"),
            t("متاح", "Available"),
            t("محجوز", "Reserved"),
            t("مسحوب", "Withdrawn"),
          ]}
          rows={rows
            .slice(0, 25)
            .map((r) => [
              date(r.created_at),
              localize(r.kind, en),
              r.order_id ?? "—",
              fmt(r.pending),
              fmt(r.available),
              fmt(r.reserved),
              fmt(r.withdrawn),
            ])}
          empty={empty}
        />
        {pager(rows.length)}
      </>
    );
  } else if (tab === "withdrawals") {
    const rows =
      await db`select id,method,amount,mask,status,reference,created_at from campus_withdrawals where ambassador_id=${id} order by id desc limit 26 offset ${offset}`;
    content = (
      <>
        {section}
        <Metrics
          items={[
            [t("المبلغ المتاح", "Available balance"), fmt(balance.available)],
            [t("الحد الأدنى", "Minimum"), fmt(policy.minimum)],
            [
              t("دورة الصرف بالأيام", "Payout cycle in days"),
              policy.schedule_days,
            ],
          ]}
        />
        {balance.available < policy.minimum ? (
          <p className="campus-empty">
            {t("متبقي", "Remaining")} {fmt(policy.minimum - balance.available)}{" "}
            {t("على الحد الأدنى للسحب", "to reach the withdrawal minimum")}
          </p>
        ) : (
          <ActionForm
            action="withdraw"
            en={en}
            label={t(
              "احجز المبلغ واطلب السحب",
              "Reserve funds and request payout",
            )}
            confirmation={t(
              "تأكيد مبلغ السحب وبيانات الحساب؟",
              "Confirm payout amount and destination?",
            )}
            reset
          >
            <label>
              {t("المبلغ بالجنيه", "Amount in EGP")}
              <input
                name="amount"
                type="number"
                step=".01"
                min={policy.minimum / 100}
                max={balance.available / 100}
                required
              />
            </label>
            <label>
              {t("طريقة السحب", "Method")}
              <select name="method">
                <option value="instapay">InstaPay</option>
                <option value="vodafone">Vodafone Cash</option>
                {policy.bank && <option value="bank">Bank transfer</option>}
              </select>
            </label>
            <label>
              {t(
                "عنوان إنستاباي أو رقم المحفظة أو IBAN المصري",
                "InstaPay address, wallet phone or Egyptian IBAN",
              )}
              <input
                name="destination"
                autoComplete="off"
                required
                maxLength={100}
              />
            </label>
            <label>
              <input name="confirm" value="yes" type="checkbox" required />
              {t(
                "راجعت المبلغ ووجهة التحويل",
                "I confirm the amount and destination",
              )}
            </label>
          </ActionForm>
        )}
        <Table
          headers={[
            "#",
            t("المبلغ", "Amount"),
            t("الوجهة", "Destination"),
            t("الحالة", "Status"),
            t("المرجع", "Reference"),
            "",
          ]}
          rows={rows.slice(0, 25).map((r) => [
            r.id,
            fmt(r.amount),
            r.method + " " + r.mask,
            localize(r.status, en),
            r.reference ?? "—",
            r.status === "pending" ? (
              <ActionForm
                key={r.id}
                en={en}
                action="cancel"
                hidden={{ id: r.id }}
                label={t("إلغاء", "Cancel")}
                confirmation={t("إلغاء طلب السحب؟", "Cancel withdrawal?")}
              >
                {null}
              </ActionForm>
            ) : (
              ""
            ),
          ])}
          empty={
            f.page === 1
              ? t("لا توجد طلبات سحب سابقة", "No previous withdrawal requests")
              : empty
          }
        />
        {pager(rows.length)}
      </>
    );
  } else if (tab === "kit") {
    const category = search.get("category") || "";
    const rows =
      await db`select * from campus_assets where published and (${category}='' or category=${category}) and (${f.course}::int is null or course_id=${f.course}) order by id desc limit 26 offset ${offset}`;
    content = (
      <>
        {section}
        <form className="campus-form">
          <input type="hidden" name="tab" value="kit" />
          <input type="hidden" name="lang" value={l} />
          <label>
            {t("الفئة", "Category")}
            <select name="category" defaultValue={category}>
              <option value="">{t("الكل", "All")}</option>
              {[
                "poster",
                "social",
                "story",
                "whatsapp",
                "video",
                "description",
                "campaign",
                "branding",
              ].map((k) => (
                <option key={k} value={k}>
                  {localize(k, en)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("الكورس", "Course")}
            <select name="course" defaultValue={f.course ?? ""}>
              <option value="">{t("الكل", "All")}</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          <button className="campus-btn">{t("تصفية", "Filter")}</button>
        </form>
        {!rows.length && <p>{empty}</p>}
        <div className="campus-grid">
          {unavailable
            ? sharing
            : rows.slice(0, 25).map((r) => {
                const body = String(r.body ?? "")
                  .replaceAll("{code}", profile.code)
                  .replaceAll("{link}", SITE_URL + "/?ref=" + profile.code);
                return (
                  <article key={r.id} className="campus-card">
                    <small>{localize(r.category, en)}</small>
                    <h3>{r.title}</h3>
                    <p>{body}</p>
                    {body && (
                      <Copy value={body} label={t("نسخ النص", "Copy text")} />
                    )}{" "}
                    {r.url && (
                      <>
                        <a href={r.url} target="_blank" rel="noreferrer">
                          {t("معاينة", "Preview")}
                        </a>{" "}
                        ·{" "}
                        <a download href={r.url}>
                          {t("تنزيل", "Download")}
                        </a>
                      </>
                    )}
                  </article>
                );
              })}
        </div>
        {pager(rows.length)}
      </>
    );
  } else if (tab === "board") {
    const scope = search.get("scope") ?? "overall",
      rows =
        await db`select s.full_name,p.university,count(o.id)::int sales from campus_profiles p join students s on s.id=p.student_id left join campus_orders o on o.ambassador_id=p.student_id and o.verified is not null and o.refunded<o.due and (${scope}<>'semester' or o.semester_id=${semester?.id ?? 0}) where p.visible and p.status='active' and (${scope}<>'university' or p.university=${profile.university}) group by p.student_id,s.full_name order by sales desc,p.student_id limit 26 offset ${offset}`;
    const campus = profile.leader
      ? await db`select count(distinct p.student_id)::int members,count(o.id)::int sales from campus_profiles p left join campus_orders o on o.ambassador_id=p.student_id and o.verified is not null and o.refunded<o.due where p.university=${profile.university} and p.status='active'`
      : [];
    content = (
      <>
        {section}
        <div className="campus-actions">
          {["overall", "university", "semester"].map((k) => (
            <Link key={k} href={link("board") + "&scope=" + k}>
              {localize(k, en)}
            </Link>
          ))}
        </div>
        <Table
          headers={[
            "#",
            t("السفير", "Ambassador"),
            t("الجامعة", "University"),
            t("المبيعات", "Sales"),
          ]}
          rows={rows
            .slice(0, 25)
            .map((r, i) => [
              offset + i + 1,
              r.full_name,
              r.university,
              r.sales,
            ])}
          empty={empty}
        />
        {pager(rows.length)}
        {campus[0] && (
          <>
            <h3>{profile.university}</h3>
            <Metrics
              items={[
                [t("السفراء النشطون", "Active ambassadors"), campus[0].members],
                [t("المبيعات المؤكدة", "Confirmed sales"), campus[0].sales],
              ]}
            />
          </>
        )}
      </>
    );
  } else if (tab === "awards") {
    const [awards, certs] = await Promise.all([
      db`select a.title,s.name,a.created_at from campus_awards a join campus_semesters s on s.id=a.semester_id where ambassador_id=${id} order by a.id desc limit 26 offset ${offset}`,
      db`select id,name,period,revoked from campus_certificates where ambassador_id=${id} order by created_at desc limit 26 offset ${offset}`,
    ]);
    content = (
      <>
        {section}
        <Table
          headers={[
            t("الإنجاز", "Achievement"),
            t("الفصل", "Semester"),
            t("التاريخ", "Date"),
          ]}
          rows={awards
            .slice(0, 25)
            .map((r) => [localize(r.title, en), r.name, date(r.created_at)])}
          empty={empty}
        />
        <h3>{t("الشهادات", "Certificates")}</h3>
        {certs.slice(0, 25).map((c) => (
          <p key={c.id}>
            <Link href={localLink("/ambassadors/verify/" + c.id, l)}>
              {c.name} · {c.period}
            </Link>
          </p>
        ))}
        {pager(Math.max(awards.length, certs.length))}
      </>
    );
  } else if (tab === "notifications") {
    const rows =
      await db`select message,created_at from campus_notices where student_id=${id} order by id desc limit 26 offset ${offset}`;
    content = (
      <>
        {section}
        <Table
          headers={[t("التاريخ", "Date"), t("الرسالة", "Message")]}
          rows={rows
            .slice(0, 25)
            .map((r) => [date(r.created_at), localize(r.message, en)])}
          empty={empty}
        />
        {pager(rows.length)}
      </>
    );
  } else if (tab === "profile") {
    content = (
      <>
        {section}
        <p>
          {s.fullName} · {profile.university}
        </p>
        <Link href="/account">
          {t("تعديل حساب الطالب", "Edit student account")}
        </Link>
        <ActionForm
          en={en}
          action="privacy"
          label={t("حفظ الخصوصية", "Save privacy settings")}
        >
          <label>
            <input
              name="visible"
              value="yes"
              type="checkbox"
              defaultChecked={profile.visible}
            />
            {t(
              "عرض اسمي وجامعتي وعدد مبيعاتي في ترتيب السفراء",
              "Show my name, university and sale count on the ambassador leaderboard",
            )}
          </label>
        </ActionForm>
      </>
    );
  } else
    content = (
      <>
        {section}
        <p>
          {t(
            "تواصل مع الأكاديمية بخصوص الأكواد أو السحب أو حالة طلبك.",
            "Contact academy staff about codes, payouts or your application.",
          )}
        </p>
        <a href={"https://wa.me/" + CONTACT_PHONE.slice(1)}>WhatsApp</a> ·{" "}
        <Link href={localLink("/ambassadors", l) + "#terms"}>
          {t("شروط البرنامج", "Program terms")}
        </Link>
      </>
    );
  return (
    <Frame l={l} path={path + "?tab=" + tab}>
      <span className="campus-eyebrow">{profile.university}</span>
      <h1>{t("مساحة السفير", "Ambassador workspace")}</h1>
      <p>{s.fullName}</p>
      <Sections tabs={tabs} tab={tab} href={link} l={l} />
      {balance.available < 0 && ["overview", "withdrawals"].includes(tab) && (
        <p className="campus-empty">
          {t(
            "الرصيد سالب بعد التسويات. تُخصم المديونية من العمولات القادمة قبل إتاحة السحب.",
            "Adjustments left a negative balance. Future commissions will cover it before withdrawals resume.",
          )}
        </p>
      )}
      {content}
    </Frame>
  );
}
