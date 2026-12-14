import Link from "next/link";
import { getClient } from "@/db";
import {
  Frame,
  TierBadge,
  language,
  localLink,
  Table,
  translate,
  type Query,
} from "../campus/ui";
import { defaultTiers, type Tiers } from "../campus/rules";
import Calculator from "./calculator";
import { campusPublicUrl } from "../campus/public-url";
import { recruitmentAbsoluteUrl } from "../recruitment/public-url";
import { SITE_URL } from "../seo";
export function generateMetadata() {
  const url = campusPublicUrl()?.href ?? "/ambassadors";
  return {
    title: "سفراء المنصور | El Mansour Campus Ambassadors",
    alternates: { canonical: url },
    openGraph: { title: "سفراء المنصور | El Mansour Campus Ambassadors", url },
  };
}
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const l = language(await searchParams),
    t = translate(l);
  const [[k], [s]] = await Promise.all([
    getClient()`select * from campus_settings`,
    getClient()`select * from campus_semesters where active and starts<=now() and ends>now()`,
  ]);
  const publicUrl = campusPublicUrl();
  const academyOrigin = publicUrl ? SITE_URL : "";
  const tiers: Tiers = s?.tiers ?? defaultTiers,
    apply = localLink(recruitmentAbsoluteUrl("/apply"), l);
  return (
    <Frame
      l={l}
      path={publicUrl?.href ?? "/ambassadors"}
      academyOrigin={academyOrigin}
    >
      <div className="campus-hero">
        <section>
          <span className="campus-eyebrow">
            {t("سفراء أكاديمية المنصور", "El Mansour Campus Ambassadors")}
          </span>
          <h1>
            {t(
              "حوّل علاقاتك في الجامعة إلى فرص.",
              "Turn Your Campus Connections Into Opportunities.",
            )}
          </h1>
          <p>
            {t(
              "مثّل أكاديمية المنصور في جامعتك. شارك كورسات تساعد زملاءك على التعلّم بسعر أقل، واكسب عمولة عن كل اشتراك مؤكّد.",
              "Represent El Mansour Academy at your university. Help classmates find affordable courses and earn a commission on verified purchases.",
            )}
          </p>
          <div className="campus-actions">
            <Link className="campus-btn" href={apply}>
              {t("قدّم لتصبح سفيرًا", "Become an Ambassador")}
            </Link>
            <Link
              className="campus-alt"
              href={localLink(academyOrigin + "/ambassador/dashboard", l)}
            >
              {t("سفير حالي؟ دخول السفراء", "Current ambassador? Sign in")}
            </Link>
            <Link
              className="campus-alt"
              href={localLink(recruitmentAbsoluteUrl("/status"), l)}
            >
              {t("متابعة طلب سابق", "Track an application")}
            </Link>
          </div>
        </section>
        <Calculator
          en={l === "en"}
          price={k.price}
          discount={k.discount}
          tiers={tiers}
        />
      </div>
      <section className="campus-block">
        <h2>{t("ماذا تكسب من المشاركة؟", "What you gain")}</h2>
        <div className="campus-grid">
          {[
            [
              t("دخل من الإحالات", "Referral earnings"),
              t(
                "شارك كودك الشخصي وتابع كل عملية شراء مؤكدة.",
                "Share your personal code and track each confirmed sale.",
              ),
            ],
            [
              t("خبرة عملية", "Hands-on experience"),
              t(
                "مثّل الأكاديمية وطوّر مهارات التسويق والتواصل داخل جامعتك.",
                "Represent the academy and practice marketing and communication on campus.",
              ),
            ],
            [
              t("شهادات ومكافآت", "Certificates and rewards"),
              t(
                "حقق أهداف المبيعات للحصول على شهادات ومزايا تعليمية وفق قواعد الفصل.",
                "Reach semester milestones to qualify for certificates and educational rewards.",
              ),
            ],
          ].map(([a, b]) => (
            <article key={a} className="campus-card">
              <h3>{a}</h3>
              <p>{b}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="campus-block">
        <div className="campus-grid">
          <div>
            <h2>{t("كيف تبدأ؟", "How it works")}</h2>
            <ol>
              {[
                t(
                  "املأ استمارة التقديم ببريدك وبيانات جامعتك.",
                  "Apply with your email and university details.",
                ),
                t(
                  "تابع الطلب بالبريد وفعّل حسابك بعد القبول.",
                  "Follow your application by email and activate after approval.",
                ),
                t(
                  "شارك رابط الكورس مع زملائك.",
                  "Share courses with your campus community.",
                ),
                t(
                  "تابع عمولتك بعد تأكيد السداد.",
                  "Track commission after payment verification.",
                ),
                t("اطلب سحب رصيدك المتاح.", "Withdraw your available balance."),
              ].map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ol>
          </div>
          <div>
            <h2>{t("مستويات السفراء", "Semester levels")}</h2>
            <Table
              headers={[
                t("المستوى", "Level"),
                t("من المبيعة رقم", "Starting sale"),
                t("العمولة", "Rate"),
              ]}
              rows={tiers.map(([n, r], i) => [
                <TierBadge key={i} index={i} en={l === "en"} />,
                n,
                r / 100 + "%",
              ])}
              empty=""
            />
          </div>
        </div>
      </section>
      <section className="campus-block" id="terms">
        <h2>{t("الأسئلة وقواعد البرنامج", "Questions and program terms")}</h2>
        {[
          [
            t("من يمكنه التقديم؟", "Who can apply?"),
            t(
              "طلاب الجامعات في مصر. تراجع الإدارة كل طلب.",
              "University students in Egypt can apply using the application form. Staff review every application.",
            ),
          ],
          [
            t("كيف تُحسب العمولة؟", "How do commissions work?"),
            t(
              "حسب صافي سعر الكورس المدفوع ومستوى السفير وقت البيع. يبدأ التدرج من جديد كل فصل دراسي.",
              "Your rate applies to the course amount paid after discounts. Progression starts again each semester.",
            ),
          ],
          [
            t("متى يمكنني السحب؟", "When can I withdraw?"),
            t(
              `بعد فترة انتظار ${k.hold_days} يومًا. الحد الأدنى ${k.minimum / 100} جنيه، وتُراجع التحويلات كل ${k.schedule_days} يومًا عبر إنستاباي أو فودافون كاش.`,
              `After a ${k.hold_days}-day hold. Minimum EGP ${k.minimum / 100}. Staff process InstaPay and Vodafone Cash payouts every ${k.schedule_days} days.`,
            ),
          ],
          [
            t("ماذا يحدث عند الاسترداد؟", "What happens after a refund?"),
            t(
              "تنخفض العمولة بنسبة المبلغ المسترد، حتى إذا سبق سحبها.",
              "Refunds reverse the proportional commission, including after a payout.",
            ),
          ],
          [
            t("ما قواعد الترويج؟", "What are the promotion rules?"),
            t(
              "استخدم مواد الأكاديمية المعتمدة. تُمنع الإحالة الذاتية والرسائل المزعجة والادعاءات المضللة ومشاركة بيانات الطلاب دون إذن.",
              "Use approved materials. Self-referrals, spam, misleading claims and unauthorized sharing of student information are prohibited.",
            ),
          ],
        ].map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
      <Link className="campus-btn" href={apply}>
        {t("قدّم طلب الانضمام", "Apply to represent your campus")}
      </Link>
    </Frame>
  );
}
