import { reportOptions } from "@/app/teaching/report-options";
import ProfilePanel from "@/app/teaching/profile-panel";
import "@/app/teaching/portal.css";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getClient } from "@/db";
import { amount } from "@/app/campus/ui";
import { report } from "@/app/teaching/reports";
import { requireControlAdmin } from "../../../control-access";
import s from "./profile.module.css";

export default async function InstructorProfile({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string; tab?: string; page?: string }>;
}) {
  const admin = await requireControlAdmin(["super_admin"]);
  const raw = (await params).id;
  const id = Number(raw);
  if (!/^[1-9]\d{0,9}$/.test(raw) || id > 2147483647) notFound();
  const query = await searchParams;
  const filters = reportOptions("people", true, query);
  const back = new URLSearchParams(filters);
  const en = query.lang === "en";
  if ((await searchParams).tab === "public")
    return (
      <ProfilePanel
        actor={{ admin: admin.id }}
        teacher={id}
        en={en}
        from={back.toString()}
        page={(query as { history?: string }).history}
      />
    );
  const lang = en ? "en" : "ar";
  const t = (ar: string, english: string) => (en ? english : ar);
  const href = (tab: string) =>
    `/control/teaching?tab=${tab}&lang=${lang}&teacher=${id}`;
  const money = (v: number | string | null) => amount(v ?? 0, lang);
  const date = (v: Date | null) =>
    v
      ? new Intl.DateTimeFormat(en ? "en-GB" : "ar-EG", {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: "Africa/Cairo",
        }).format(v)
      : "—";
  const data = await getClient().begin(
    "isolation level repeatable read",
    async (tx) => {
      const [p] =
        await tx`select exists(select from teaching_directory d where d.teacher=p.id) live,p.id,p.name,p.email,p.bio,p.status,p.destination,p.can_edit,p.accepted,p.agreement,p.expires,p.student,
 (select notice from teaching_terms where teacher=p.id and id::text=p.agreement) accepted_notice,
 p.expires<=now() expired,coalesce(a.phone,u.phone) phone,coalesce(a.faculty,u.faculty) faculty,coalesce(a.university,u.university) university,
 coalesce(a.email_verified_at,u.email_verified_at) verified,coalesce(a.last_login_at,u.last_login_at) last_login,
 (select min(starts) from teaching_terms where teacher=p.id) invited,
 (select count(*) from teaching_courses where teacher=p.id) courses,
 (select count(distinct e.student_id) from enrollments e join teaching_courses m on m.course=e.course_id where m.teacher=p.id and e.status in ('active','completed')) learners
 from teaching_profiles p left join teaching_accounts a on a.teacher=p.account_id left join students u on u.id=p.student where p.id=${id}`;
      if (!p) return null;
      const summary: Record<string, string | number | null> = (
        await report(tx, { admin: admin.id }, { tab: "overview", teacher: id })
      ).summary!;
      const terms =
        await tx`select id,rate,shared,budget,notice,referral,starts from teaching_terms where teacher=${id} order by starts desc,id desc limit 1`;
      const courses =
        await tx`select m.course,c.title,c.price_piasters price,c.published,m.selling,
 (select count(*) from enrollments where course_id=m.course and status in ('active','completed')) learners,
 (select sum(net) from teaching_report where course=m.course and teacher=m.teacher) net
 from teaching_courses m join courses c on c.id=m.course where m.teacher=${id} order by m.course desc limit 6`;
      const requests =
        await tx`select r.kind,r.status,r.created,r.feedback,c.title from teaching_requests r join teaching_courses m using(course)
 join courses c on c.id=m.course where m.teacher=${id} and r.status not in ('draft','cancelled') order by r.created desc limit 5`;
      const payouts =
        await tx`select period,amount,status,updated from teaching_payouts where teacher=${id} order by updated desc limit 5`;
      const events = await tx`select action,created from teaching_audit where
 (entity=${raw} and action in ('invite','resend','accept','separate_login','edit','status','profile'))
 or (action='terms' and detail->'after'->>'teacher'=${raw})
 order by id desc limit 8`;
      return {
        p,
        summary,
        agreement: terms[0],
        courses,
        requests,
        payouts,
        events,
      };
    },
  );
  if (!data) notFound();
  const { p, agreement: g, summary: f } = data;
  const labels: Record<string, string> = {
    active: "نشط",
    invited: "بانتظار التفعيل",
    expired: "انتهت الدعوة",
    suspended: "موقوف",
    deactivated: "غير مفعّل",
    pending: "قيد المراجعة",
    approved: "مقبول",
    rejected: "مرفوض",
    changes: "مطلوب تعديل",
    content: "المحتوى",
    price: "السعر",
    promo: "كود خصم",
    reserved: "محجوز",
    paid: "مدفوع",
    failed: "فشل",
    cancelled: "ملغى",
    reversed: "تم عكس التحويل",
    platform: "المنصة",
    teacher: "المحاضر",
    shared: "مشترك",
    invite: "إنشاء الدعوة",
    resend: "تجديد الدعوة",
    accept: "قبول الدعوة",
    separate_login: "فصل حساب المحاضر",
    edit: "تعديل الملف والصلاحيات",
    status: "تحديث الحالة",
    profile: "تحديث الملف الشخصي",
    terms: "تحديث الاتفاق",
  };
  const label = (v: string) => (en ? v.replaceAll("_", " ") : (labels[v] ?? v));
  const status = p.status === "invited" && p.expired ? "expired" : p.status;
  const facts = (items: [string, string | number | null][]) => (
    <dl className={s.facts}>
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>
            <bdi>{v || "—"}</bdi>
          </dd>
        </div>
      ))}
    </dl>
  );
  const empty = (
    <p className={s.empty}>{t("لا توجد سجلات حتى الآن", "No records yet")}</p>
  );
  const heading = (title: string, tab: string) => (
    <header>
      <h2>{title}</h2>
      <Link href={href(tab)}>{t("عرض الكل", "View all")}</Link>
    </header>
  );
  return (
    <article className={s.profile} dir={en ? "ltr" : "rtl"} lang={lang}>
      <nav>
        <Link href={`/control/teaching?tab=people&${back}`}>
          {t("→ كل المحاضرين", "← All instructors")}
        </Link>
        <Link href={`?tab=public&${back}`}>
          {t("الملف الشخصي العام", "Public Profile")}
        </Link>
        <Link
          href={`?${new URLSearchParams({ ...filters, lang: en ? "ar" : "en" })}`}
        >
          {en ? "العربية" : "English"}
        </Link>
      </nav>
      <div className={s.hero}>
        <div className={s.avatar} aria-hidden="true">
          {p.name
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((x: string) => x[0])
            .join("")}
        </div>
        <div>
          <small>
            {t("ملف المحاضر", "Instructor profile")} #{id}
          </small>
          <h1>{p.name}</h1>
          <bdi>{p.email}</bdi>
        </div>
        <strong className={s.status}>{label(status)}</strong>
      </div>
      <nav>
        <a href="#account">{t("الحساب", "Account")}</a>
        <Link href={"?tab=public&" + back}>
          {p.live
            ? t("ملف منشور", "Live profile")
            : t("ملف غير ظاهر", "Private profile")}
        </Link>
        <a href="#courses">{t("الكورسات", "Courses")}</a>
        <a href="#money">{t("المال", "Finance")}</a>
        <a href="#history">{t("التاريخ", "History")}</a>
      </nav>
      <div className={s.tiles}>
        {[
          [
            t("صافي المبيعات لكل الفترات", "All-time net sales"),
            money(f.net),
            "sales",
          ],
          [
            t("طلاب نشطون أو أتموا الكورس", "Active or completed learners"),
            p.learners,
            "students",
          ],
          [
            t("طلبات بانتظار المراجعة", "Pending requests"),
            String(f.pending),
            "requests",
          ],
          [
            t("الرصيد بعد الحجز", "Balance after reservations"),
            money(f.balance),
            "wallet",
          ],
        ].map(([key, value, tab]) => (
          <Link
            key={tab}
            href={href(tab) + (tab === "requests" ? "&status=pending" : "")}
          >
            <small>{key}</small>
            <strong>{value}</strong>
          </Link>
        ))}
      </div>
      <div className={s.grid}>
        <section id="account">
          <h2>{t("بيانات المحاضر", "Instructor details")}</h2>
          {p.bio && <p className={s.note}>{p.bio}</p>}
          {facts([
            [t("رقم الهاتف", "Phone"), p.phone],
            [t("الجامعة أو جهة العمل", "University or employer"), p.university],
            [t("الكلية أو التخصص", "Faculty or specialty"), p.faculty],
            [
              t("نوع الحساب", "Account"),
              p.student
                ? t("مرتبط بطالب", "Linked student") + " #" + p.student
                : p.accepted
                  ? t("محاضر مستقل", "Standalone instructor")
                  : null,
            ],
            [
              t("صلاحية المحتوى", "Content access"),
              p.can_edit ? t("تعديل", "Edit") : t("قراءة فقط", "Read only"),
            ],
            [t("التحقق من البريد", "Email verified"), date(p.verified)],
            [t("تاريخ الدعوة", "Invited"), date(p.invited)],
            [
              p.accepted
                ? t("قبول الدعوة", "Accepted")
                : t("انتهاء الدعوة", "Invitation expires"),
              date(p.accepted || p.expires),
            ],
            [
              t("آخر تسجيل دخول للحساب", "Last account sign-in"),
              date(p.last_login),
            ],
          ])}
        </section>
        <section>
          {heading(
            t("اتفاق التدريس الحالي", "Current teaching agreement"),
            "terms",
          )}
          {g ? (
            <>
              <p className={s.note}>{g.notice}</p>
              {p.accepted_notice && p.agreement !== String(g.id) && (
                <details>
                  <summary>
                    {t("نص الاتفاق عند التفعيل", "Original agreement text")}
                  </summary>
                  <p className={s.note}>{p.accepted_notice}</p>
                </details>
              )}
              {facts([
                [t("الاتفاق الحالي", "Current agreement"), "#" + g.id],
                [
                  t("الاتفاق المقبول عند التفعيل", "Accepted on activation"),
                  p.agreement ? "#" + p.agreement : null,
                ],
                [t("تاريخ السريان", "Effective from"), date(g.starts)],
                [t("عمولة المنصة", "Platform commission"), g.rate / 100 + "%"],
                [
                  t("تمويل التشغيل", "Operating costs"),
                  label(g.shared ? "shared" : "platform"),
                ],
                [
                  t("تمويل عمولة السفير", "Referral funding"),
                  label(g.referral),
                ],
                [t("سقف التكلفة الشهري", "Monthly cost cap"), money(g.budget)],
              ])}
            </>
          ) : (
            empty
          )}
        </section>
        <section id="money">
          {heading(t("المبيعات طوال الفترة", "Lifetime sales"), "sales")}
          {facts([
            [t("الطلبات المؤكدة", "Verified orders"), String(f.orders)],
            [t("السعر قبل الخصومات", "Gross sales"), money(f.gross)],
            [t("الخصومات", "Discounts"), money(f.discount)],
            [t("المحصّل", "Collected"), money(f.due)],
            [t("المسترد", "Refunds"), money(f.refunded)],
            [t("صافي المبيعات", "Net sales"), money(f.net)],
          ])}
          <Link href={href("promos")}>{t("أكواد الخصم", "Promo codes")}</Link>
        </section>
        <section>
          {heading(t("المستحقات والمحفظة", "Earnings and wallet"), "wallet")}
          {facts([
            [
              t("أرباح تقديرية قبل الإقفال", "Estimated open earnings"),
              f.estimate == null
                ? t("غير متاح", "Unavailable")
                : money(f.estimate),
            ],
            [t("مستحقات نهائية", "Finalized earnings"), money(f.finalized)],
            [t("تم تحويله", "Paid"), money(f.paid)],
            [t("محجوز للتحويل", "Reserved"), money(f.reserved)],
            [
              t("الرصيد بعد الحجز", "Balance after reservations"),
              money(f.balance),
            ],
            [
              t("آخر ٤ أرقام للتحويل", "Payout ending"),
              p.destination ? "•••• " + p.destination : null,
            ],
          ])}
          <Link href={href("lines")}>
            {t("تفاصيل التسويات والخصومات", "Settlement details")}
          </Link>
        </section>
        <section id="courses" className={s.wide}>
          {heading(t("أحدث الكورسات", "Latest courses"), "courses")}
          {data.courses.length
            ? data.courses.map((c) => (
                <Link
                  key={c.course}
                  className={s.row}
                  href={href("courses") + "&course=" + c.course}
                >
                  <strong>{c.title}</strong>
                  <span>
                    {c.published
                      ? t("منشور", "Published")
                      : t("غير منشور", "Unpublished")}{" "}
                    ·{" "}
                    {c.selling
                      ? t("البيع متاح", "Selling")
                      : t("البيع متوقف", "Sales paused")}
                  </span>
                  <span>
                    {t("السعر", "Price")} {money(c.price)}
                  </span>
                  <span>
                    {t("الطلاب", "Students")} {c.learners}
                  </span>
                  <span>
                    {t("صافي المبيعات", "Net sales")} {money(c.net)}
                  </span>
                </Link>
              ))
            : empty}
        </section>
        <section>
          {heading(t("أحدث الطلبات", "Recent requests"), "requests")}
          {data.requests.length
            ? data.requests.map((r, i) => (
                <div className={s.row} key={i}>
                  <strong>
                    {r.title} · {label(r.kind)}
                  </strong>
                  <span>{label(r.status)}</span>
                  <small>{date(r.created)}</small>
                  {r.feedback && <p>{r.feedback}</p>}
                </div>
              ))
            : empty}
        </section>
        <section>
          {heading(t("آخر التحويلات", "Latest payouts"), "payouts")}
          {data.payouts.length
            ? data.payouts.map((r, i) => (
                <div className={s.row} key={i}>
                  <strong>{money(r.amount)}</strong>
                  <span>
                    {r.period} · {label(r.status)}
                  </span>
                  <small>{date(r.updated)}</small>
                </div>
              ))
            : empty}
        </section>
        <section id="history" className={s.wide}>
          <h2>{t("آخر أحداث الحساب", "Recent account activity")}</h2>
          {data.events.length
            ? data.events.map((r, i) => (
                <div className={s.row} key={i}>
                  <strong>{label(r.action)}</strong>
                  <small>{date(r.created)}</small>
                </div>
              ))
            : empty}
        </section>
      </div>
      <small>
        {t(
          "كل المواعيد بتوقيت القاهرة. المبالغ بالجنيه المصري.",
          "Cairo time · All amounts in EGP.",
        )}
      </small>
    </article>
  );
}
