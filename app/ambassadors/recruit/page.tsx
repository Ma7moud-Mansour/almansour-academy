import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { requestHost } from "@/app/campus/public-url";
import {
  isRecruitmentHost,
  recruitmentBasePath,
  recruitmentPublicUrl,
} from "@/app/recruitment/public-url";
import { getPublicProgramSettings } from "@/app/recruitment/service";
import { RecruitmentShell, withLang } from "@/app/recruitment/shell";
import type { RecruitmentLang } from "@/app/recruitment/constants";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const configured = recruitmentPublicUrl();
  const canonical = configured
    ? configured.origin + "/"
    : "/ambassadors/recruit";
  return {
    title:
      "برنامج سفراء أكاديمية المنصور | El Mansour Campus Ambassador Program",
    description:
      "انضم إلى شبكة سفراء أكاديمية المنصور في الجامعات المصرية — مثّل جامعتك، طوّر مهارات التسويق والتواصل، واكسب عمولات عن الإحالات المؤهلة.",
    alternates: { canonical },
    openGraph: {
      title:
        "Become an El Mansour Campus Ambassador | كن سفيرًا لأكاديمية المنصور",
      url: canonical,
    },
  };
}

export default async function RecruitmentLandingPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const query = await searchParams;
  const lang: RecruitmentLang = query.lang === "en" ? "en" : "ar";
  const en = lang === "en";
  const t = (ar: string, enText: string) => (en ? enText : ar);

  const host = requestHost(await headers());
  const onRecruitmentHost = isRecruitmentHost(host);
  const basePath = recruitmentBasePath(onRecruitmentHost);
  const currentPath = basePath || "/";
  const applyHref = withLang(`${basePath}/apply`, lang);
  const statusHref = withLang(`${basePath}/status`, lang);

  const settings = await getPublicProgramSettings().catch(() => ({
    applicationsOpen: true,
    responseTimeAr: null,
    responseTimeEn: null,
    showCommissionRatesPublic: false,
    showCertificatesPublic: false,
    showRewardsPublic: false,
    faqCommissionsAr: null,
    faqCommissionsEn: null,
    faqPayoutsAr: null,
    faqPayoutsEn: null,
    privacyNoticeVersion: "2026-v1",
    programTermsVersion: "2026-v1",
    dataRetentionDays: 365,
  }));

  const benefits = [
    {
      title: t(
        "عمولات عن الاشتراكات المؤهلة",
        "Earn commissions from eligible course subscriptions",
      ),
      desc: t(
        "احصل على عمولة معتمدة مقابل كل اشتراك مؤهل يتم عبر كودك أو رابط الإحالة الخاص بك.",
        "Earn approved commissions for eligible student course subscriptions attributed to your referrals.",
      ),
      icon: (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v10M15 9.5c0-1.1-1.3-2-3-2s-3 .9-3 2 1.3 2 3 2 3 .9 3 2-1.3 2-3 2-3-.9-3-2" />
        </svg>
      ),
    },
    {
      title: t("كود ترويجي خاص بك", "Receive a unique promotional code"),
      desc: t(
        "يصدر لك كود فريد يسهل مشاركته مع زملائك في الجامعة وعلى قنوات التواصل المعتمدة.",
        "Get your own trackable promo code tailored for sharing across campus communities.",
      ),
      icon: (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82Z" />
          <circle cx="7" cy="7" r="1.2" />
        </svg>
      ),
    },
    {
      title: t(
        "لوحة متابعة أداء شخصية",
        "Access a personal performance dashboard",
      ),
      desc: t(
        "تابع الإحالات والمبيعات المؤكدة وتفاصيل حسابك بكل شفافية من خلال لوحة السفير.",
        "Monitor your referrals, confirmed enrollments, and account activity transparently in one place.",
      ),
      icon: (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 3v18h18" />
          <path d="M7 15l4-4 3 3 6-7" />
        </svg>
      ),
    },
    {
      title: t(
        "تطوير مهارات التسويق والتواصل",
        "Develop real-world marketing and communication skills",
      ),
      desc: t(
        "اكتسب خبرة عملية حقيقية في التواصل الطلابي وتنفيذ الحملات التعليمية داخل الحرم الجامعي.",
        "Build practical experience in campus outreach, student communication, and digital campaigns.",
      ),
      icon: (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      ),
    },
    {
      title: t(
        "بناء علاقات مهنية وجامعية",
        "Build professional and university connections",
      ),
      desc: t(
        "انضم إلى شبكة طلابية نشطة من مختلف الجامعات المصرية وتواصل مباشرة مع فريق الأكاديمية.",
        "Connect with motivated student leaders across Egyptian universities and the academy team.",
      ),
      icon: (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      ),
    },
    {
      title: t(
        "مواد تسويقية وإرشاد مستمر",
        "Receive marketing resources and guidance",
      ),
      desc: t(
        "احصل على تصاميم جاهزة ونصوص معتمدة وإرشادات عملية تساعدك على الترويج باحترافية.",
        "Use ready-to-share approved creatives, copy templates, and practical outreach playbooks.",
      ),
      icon: (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="4" width="18" height="14" rx="2" />
          <path d="M8 20h8M12 18v2" />
        </svg>
      ),
    },
    {
      title: t(
        "فرص قيادة وتدرّج حسب الأداء",
        "Unlock performance-based rewards and leadership opportunities",
      ),
      desc: settings.showRewardsPublic
        ? t(
            "تأهل لمستويات قيادية ومزايا معتمدة من الإدارة وفق أدائك والتزامك طوال الفصل.",
            "Progress toward campus leadership roles and admin-approved performance perks.",
          )
        : t(
            "فرص تدرج لمسؤوليات قيادية داخل جامعتك وفق تقييم الأداء وموافقة إدارة البرنامج.",
            "Earn consideration for campus leadership responsibilities based on verified performance and admin approval.",
          ),
      icon: (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2l3 7h7l-5.5 4.2L18.5 21 12 16.8 5.5 21l2-7.8L2 9h7z" />
        </svg>
      ),
    },
    {
      title: t(
        "تقدير للأداء المتميز",
        "Receive recognition for outstanding performance",
      ),
      desc: settings.showCertificatesPublic
        ? t(
            "توثيق رسمي وتقدير للسفراء المتميزين وفق معايير الأداء المعتمدة من الإدارة.",
            "Receive formal recognition and admin-approved credentials for verified excellence.",
          )
        : t(
            "إبراز وتقدير السفراء الأكثر التزامًا وتأثيرًا في مجتمعاتهم الجامعية داخل الأكاديمية.",
            "Stand out through formal recognition for consistent impact and professional representation.",
          ),
      icon: (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="8" r="5" />
          <path d="M8.5 12.8 7 21l5-2.5L17 21l-1.5-8.2" />
        </svg>
      ),
    },
  ];

  const steps = [
    {
      num: "01",
      title: t("قدّم طلبك", "Submit your application"),
      desc: t(
        "أكمل استمارة التقديم في 3 إلى 5 دقائق ببياناتك الجامعية وطريقة تواصلك مع مجتمعك الطلابي.",
        "Complete the four-step application in 3–5 minutes with your campus profile and outreach approach.",
      ),
    },
    {
      num: "02",
      title: t("المراجعة والقبول", "Get reviewed and accepted"),
      desc: t(
        "يراجع فريق أكاديمية المنصور طلبك بعناية ويقيّم مدى توافقك مع أهداف البرنامج.",
        "The El Mansour Academy team reviews every application individually against program criteria.",
      ),
    },
    {
      num: "03",
      title: t(
        "استلم حسابك وكودك الترويجي",
        "Receive your ambassador account and promotional code",
      ),
      desc: t(
        "بعد القبول وتأكيد الشروط المعتمدة، يتم تفعيل حساب السفير وإصدار كود الترويج الخاص بك.",
        "Once accepted and onboarded with approved terms, receive your ambassador account and unique promo code.",
      ),
    },
    {
      num: "04",
      title: t(
        "روّج للكورسات واكسب العمولات",
        "Promote courses and earn commissions from eligible referrals",
      ),
      desc: t(
        "شارك الكورسات المعتمدة مع زملائك وتابع الإحالات المؤهلة وعمولاتك عبر لوحتك الخاصة.",
        "Share approved courses with classmates and earn commissions on verified eligible subscriptions.",
      ),
    },
  ];

  const criteria = [
    t("طلاب جامعيون نشطون في جامعاتهم", "Active university students"),
    t(
      "لديهم علاقات قوية وحضور إيجابي داخل المجتمع الجامعي",
      "Well-connected within their university community",
    ),
    t("يجيدون التواصل الواضح والمقنع مع زملائهم", "Good communicators"),
    t(
      "يتحلّون بالمسؤولية والالتزام بالمواعيد والقواعد",
      "Responsible and committed",
    ),
    t(
      "مهتمون بالتسويق أو القيادة الطلابية أو ريادة الأعمال",
      "Interested in marketing, leadership, or entrepreneurship",
    ),
    t(
      "مستعدون لتمثيل أكاديمية المنصور بصورة مهنية راقية",
      "Willing to represent the academy professionally",
    ),
  ];

  const defaultCommissionsAr =
    "تُحسب العمولات بناءً على الاشتراكات المؤكّدة والمؤهلة وفق سياسة البرنامج المعتمدة من إدارة أكاديمية المنصور، ويتم إبلاغ كل سفير مقبول بنسبة العمولة والشروط التجارية الكاملة بوضوح قبل بدء المشاركة.";
  const defaultCommissionsEn =
    "Commissions are calculated on verified eligible course subscriptions under El Mansour Academy's approved program policy. Exact commission terms are communicated clearly to accepted applicants before onboarding.";

  const defaultPayoutsAr =
    "تتم مراجعة وصرف العمولات المستحقة وفق جدول الصرف وطرق الدفع المعتمدة من إدارة الأكاديمية بعد التحقق من الاشتراكات المؤهلة، وتُشارك جميع التفاصيل المعتمدة مع السفير عند القبول.";
  const defaultPayoutsEn =
    "Eligible commissions are reviewed and paid according to El Mansour Academy's approved payout schedule and supported local payment methods after verification. Full payout details are shared upon acceptance.";

  const faqs = [
    {
      q: t(
        "هل يشترط وجود خبرة سابقة في التسويق؟",
        "Is previous marketing experience required?",
      ),
      a: t(
        "لا، الخبرة السابقة في التسويق غير إلزامية. نبحث أولًا عن طلاب نشطين لديهم شغف بالتواصل والقيادة واستعداد للتعلّم، ونوفّر للمقبولين مواد تسويقية وإرشادات عملية.",
        "No, previous marketing experience is not mandatory. We prioritize active, reliable university students with strong communication skills and provide marketing resources and guidance.",
      ),
    },
    {
      q: t("هل الانضمام إلى البرنامج مجاني؟", "Is joining the program free?"),
      a: t(
        "نعم، التقديم والانضمام إلى برنامج سفراء أكاديمية المنصور مجاني تمامًا ولا يتطلب أي رسوم.",
        "Yes, applying to and participating in the El Mansour Campus Ambassador Program is completely free.",
      ),
    },
    {
      q: t("كيف يتم حساب العمولات؟", "How are commissions calculated?"),
      a: en
        ? settings.faqCommissionsEn || defaultCommissionsEn
        : settings.faqCommissionsAr || defaultCommissionsAr,
    },
    {
      q: t("كيف ومتى يتم صرف العمولات؟", "How and when are commissions paid?"),
      a: en
        ? settings.faqPayoutsEn || defaultPayoutsEn
        : settings.faqPayoutsAr || defaultPayoutsAr,
    },
    {
      q: t(
        "هل يمكن لطلاب أي جامعة التقديم؟",
        "Can students from any university apply?",
      ),
      a: t(
        "نعم، التقديم متاح لطلاب الجامعات الحكومية والأهلية والخاصة والتكنولوجية والمعاهد العليا في جميع محافظات مصر. يمكنك اختيار جامعتك من القائمة أو إضافتها عبر خيار «أخرى».",
        "Yes. Students from Egyptian public, national, private, technological universities, and higher institutes can apply. If your institution is not listed, you can select Other and enter it directly.",
      ),
    },
    {
      q: t(
        "هل سأحصل على كود ترويجي خاص بي؟",
        "Will I receive my own promotional code?",
      ),
      a: t(
        "نعم، بمجرد قبول طلبك وتفعيل حساب السفير يتم إصدار كود ترويجي فريد مرتبط بحسابك ولوحة الأداء الخاصة بك.",
        "Yes. Once accepted and activated, you receive a unique promotional code linked directly to your ambassador account and dashboard.",
      ),
    },
    {
      q: t(
        "هل يمكنني المشاركة بجانب دراستي الجامعية؟",
        "Can I participate alongside my studies?",
      ),
      a: t(
        "بالتأكيد. البرنامج مصمم بمرونة كاملة ليتناسب مع جدول الدراسة والامتحانات، ويمكنك اختيار عدد الساعات الأسبوعية المناسبة لك أثناء التقديم.",
        "Absolutely. The program is designed to stay flexible around lectures and exams, and you can indicate your realistic weekly availability in your application.",
      ),
    },
    {
      q: t(
        "ماذا يحدث بعد إرسال طلب التقديم؟",
        "What happens after submitting my application?",
      ),
      a: t(
        "ستحصل فورًا على رقم مرجعي فريد ورابط آمن لمتابعة حالة طلبك. يراجع فريق الأكاديمية طلبك، وقد يتواصل معك لطلب معلومات إضافية أو تحديد مقابلة قصيرة قبل اتخاذ القرار النهائي.",
        "You immediately receive a unique reference number and a secure link to track your application status. Our team reviews every submission and may request additional details or schedule a brief interview before a final decision.",
      ),
    },
  ];

  return (
    <RecruitmentShell
      lang={lang}
      currentPath={currentPath}
      basePath={basePath}
      onRecruitmentHost={onRecruitmentHost}
    >
      {/* Hero Section */}
      <section className="recruit-hero">
        <div className="recruit-wrap recruit-hero-grid">
          <div>
            <span className="recruit-eyebrow">
              {t(
                "برنامج سفراء أكاديمية المنصور",
                "El Mansour Academy Official Program",
              )}
            </span>
            <h1>
              {t(
                "كن سفيرًا لأكاديمية المنصور في جامعتك.",
                "Become an El Mansour Campus Ambassador.",
              )}
            </h1>
            <p className="recruit-hero-sub">
              {t(
                "مثّل جامعتك. ادعم مجتمعك الطلابي. وانمُ معنا.",
                "Represent your university. Empower your community. Grow with us.",
              )}
            </p>
            <p className="recruit-hero-desc">
              {t(
                "انضم إلى شبكة متنامية من طلاب الجامعات، ساعد زملاءك في الوصول إلى محتوى تعليمي عالي الجودة، طوّر مهارات تسويق حقيقية، واكسب عمولات مقابل الإحالات الناجحة.",
                "Join a growing network of university students, help your colleagues access quality educational content, develop real marketing skills, and earn commissions for successful referrals.",
              )}
            </p>

            {!settings.applicationsOpen && (
              <div className="recruit-alert is-info" role="status">
                {t(
                  "التقديم للدفعة الحالية مغلق مؤقتًا. يمكنك متابعة حالة طلبك السابق أو العودة قريبًا.",
                  "Applications for the current cohort are temporarily closed. You can check an existing application status or return soon.",
                )}
              </div>
            )}

            <div className="recruit-hero-actions">
              <Link className="recruit-btn" href={applyHref}>
                {t("قدّم الآن", "Apply Now")}
              </Link>
              <Link
                className="recruit-btn-outline"
                href={withLang(currentPath + "#about", lang)}
              >
                {t("استكشف البرنامج", "Explore the Program")}
              </Link>
            </div>

            <div className="recruit-hero-meta">
              <span>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </svg>
                {t("وقت التقديم: 3 – 5 دقائق", "Application time: 3–5 minutes")}
              </span>
              <span>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                  <path d="M6 12v5c3 2 9 2 12 0v-5" />
                </svg>
                {t(
                  "مفتوح لجميع الجامعات والمعاهد في مصر",
                  "Open to all Egyptian universities & institutes",
                )}
              </span>
              <Link className="recruit-btn-subtle" href={statusHref}>
                {t(
                  "هل قدّمت مسبقًا؟ تابع حالة طلبك",
                  "Already applied? Check status",
                )}
              </Link>
            </div>
          </div>

          <aside
            className="recruit-visual-card"
            aria-label={t("ملخص برنامج السفراء", "Campus Ambassador overview")}
          >
            <div className="recruit-visual-top">
              <div>
                <strong style={{ display: "block", fontSize: "17px" }}>
                  {t("شبكة السفراء الجامعيين", "Campus Leadership Network")}
                </strong>
                <small style={{ color: "#bfd0e6", fontSize: "13px" }}>
                  {t(
                    "الجامعات المصرية · التعليم والتكنولوجيا",
                    "Egyptian Universities · Education & Tech",
                  )}
                </small>
              </div>
              <span className="recruit-visual-tag">
                {settings.applicationsOpen
                  ? t("باب التقديم مفتوح", "Now Recruiting")
                  : t("التقديم مغلق مؤقتًا", "Paused")}
              </span>
            </div>

            <ul className="recruit-visual-list">
              <li>
                <span className="recruit-visual-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                    <path d="M6 12v5c3 2 9 2 12 0v-5" />
                  </svg>
                </span>
                <div>
                  <strong>
                    {t("تمثيل رسمي في جامعتك", "Official Campus Presence")}
                  </strong>
                  <small>
                    {t(
                      "اربط زملاءك بكورسات عملية ومحتوى تعليمي موثوق من أكاديمية المنصور.",
                      "Connect classmates with practical, structured courses from El Mansour Academy.",
                    )}
                  </small>
                </div>
              </li>
              <li>
                <span className="recruit-visual-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <rect x="3" y="4" width="18" height="16" rx="2" />
                    <path d="M7 9h10M7 13h6" />
                  </svg>
                </span>
                <div>
                  <strong>
                    {t("كود شخصي ولوحة متابعة", "Personal Code & Dashboard")}
                  </strong>
                  <small>
                    {t(
                      "تتبّع شفاف للإحالات المؤكدة والمواد التسويقية المعتمدة من مكان واحد.",
                      "Track verified referrals and access approved campaign assets in one workspace.",
                    )}
                  </small>
                </div>
              </li>
              <li>
                <span className="recruit-visual-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <path d="M12 20V10M18 20V4M6 20v-4" />
                  </svg>
                </span>
                <div>
                  <strong>
                    {t("خبرة عملية ونمو مهني", "Real Growth & Experience")}
                  </strong>
                  <small>
                    {t(
                      "طوّر مهارات التواصل والتسويق بمرونة تامة تتناسب مع جدولك الدراسي.",
                      "Build hands-on marketing and leadership skills with study-friendly flexibility.",
                    )}
                  </small>
                </div>
              </li>
            </ul>

            <div className="recruit-visual-foot">
              <span>
                {t(
                  "مراجعة فردية لكل طلب",
                  "Human review for every application",
                )}
              </span>
              <span>{t("التقديم مجاني 100%", "100% Free to join")}</span>
            </div>
          </aside>
        </div>
      </section>

      {/* About the Program */}
      <section id="about" className="recruit-section recruit-section-alt">
        <div className="recruit-wrap">
          <div className="recruit-section-head">
            <span className="recruit-eyebrow">
              {t("عن البرنامج", "About the Program")}
            </span>
            <h2>
              {t(
                "جسر حقيقي بين أكاديمية المنصور وطلاب الجامعات المصرية",
                "A direct bridge between El Mansour Academy and Egyptian campuses",
              )}
            </h2>
            <p>
              {t(
                "صُمم برنامج سفراء أكاديمية المنصور لتمكين الطلاب المميزين من تمثيل الأكاديمية داخل جامعاتهم، ومساعدة زملائهم في اختيار الكورسات المناسبة، وبناء خبرة تسويقية وقيادية حقيقية قبل التخرج.",
                "The El Mansour Campus Ambassador Program empowers driven university students to represent the academy on campus, guide peers toward practical learning tracks, and build real marketing and leadership experience before graduation.",
              )}
            </p>
          </div>

          <div className="recruit-about-grid">
            <article className="recruit-card">
              <div className="recruit-icon-badge" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M12 2 2 7l10 5 10-5-10-5Z" />
                  <path d="m2 17 10 5 10-5M2 12l10 5 10-5" />
                </svg>
              </div>
              <h3>{t("أثر تعليمي حقيقي", "Meaningful Educational Impact")}</h3>
              <p>
                {t(
                  "ساعد زملاءك على اكتشاف مسارات تعليمية منظمة في البرمجة والمواد الجامعية العملية.",
                  "Help classmates discover structured university courses that build measurable technical and academic skills.",
                )}
              </p>
            </article>

            <article className="recruit-card">
              <div className="recruit-icon-badge" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
              </div>
              <h3>{t("تسويق مهني ومسؤول", "Responsible Campus Marketing")}</h3>
              <p>
                {t(
                  "نعتمد على التواصل الصادق والقيمة الحقيقية، مع توفير مواد معتمدة تضمن تمثيلًا راقيًا للأكاديمية.",
                  "We rely on honest peer communication and academy-approved assets — never spam or exaggerated promises.",
                )}
              </p>
            </article>

            <article className="recruit-card">
              <div className="recruit-icon-badge" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
              </div>
              <h3>
                {t("شفافية كاملة مع الإدارة", "Full Transparency & Support")}
              </h3>
              <p>
                {t(
                  "تتوضح جميع شروط العمولات والمستويات المعتمدة مع فريق الإدارة قبل بدء نشاطك، مع متابعة مستمرة عبر لوحة السفير.",
                  "All approved commission terms and level progression paths are shared clearly before onboarding and tracked inside your dashboard.",
                )}
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* Program Benefits */}
      <section id="benefits" className="recruit-section">
        <div className="recruit-wrap">
          <div className="recruit-section-head">
            <span className="recruit-eyebrow">
              {t("مزايا البرنامج", "Program Benefits")}
            </span>
            <h2>
              {t(
                "ماذا تستفيد عند انضمامك كسفير لأكاديمية المنصور؟",
                "What you gain as an El Mansour Campus Ambassador",
              )}
            </h2>
            <p>
              {t(
                "مجموعة متكاملة من الأدوات والخبرات والعمولات المعتمدة لدعم نجاحك داخل جامعتك.",
                "Practical tools, marketing guidance, and transparent referral commissions built to support your campus impact.",
              )}
            </p>
          </div>

          <div className="recruit-benefits-grid">
            {benefits.map((item) => (
              <article key={item.title} className="recruit-card">
                <div className="recruit-icon-badge">{item.icon}</div>
                <h3>{item.title}</h3>
                <p>{item.desc}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section
        id="how-it-works"
        className="recruit-section recruit-section-alt"
      >
        <div className="recruit-wrap">
          <div className="recruit-section-head">
            <span className="recruit-eyebrow">
              {t("كيف يعمل البرنامج", "How It Works")}
            </span>
            <h2>
              {t(
                "أربع خطوات واضحة للانضمام والبدء",
                "Four simple steps from application to campus impact",
              )}
            </h2>
          </div>

          <div className="recruit-steps-grid">
            {steps.map((step) => (
              <article key={step.num} className="recruit-step-card">
                <div className="recruit-step-num" aria-hidden="true">
                  {step.num}
                </div>
                <h3>{step.title}</h3>
                <p>{step.desc}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Who We Are Looking For */}
      <section id="who" className="recruit-section">
        <div className="recruit-wrap">
          <div className="recruit-section-head">
            <span className="recruit-eyebrow">
              {t("من نبحث عنه", "Who We Are Looking For")}
            </span>
            <h2>
              {t(
                "صفات السفير المثالي في مجتمعه الجامعي",
                "Who thrives in the ambassador network",
              )}
            </h2>
          </div>

          <div className="recruit-criteria-layout">
            <ul className="recruit-criteria-list">
              {criteria.map((trait) => (
                <li key={trait}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                  <span>{trait}</span>
                </li>
              ))}
            </ul>

            <div className="recruit-callout">
              <h3>
                {t(
                  "الخبرة التسويقية السابقة ليست شرطًا",
                  "Previous marketing experience is not mandatory",
                )}
              </h3>
              <p>
                {t(
                  "إذا كنت طالبًا نشطًا وموثوقًا بين زملائك ولديك حماس حقيقي للتعلّم والمبادرة، نشجعك على التقديم. نوفّر للمقبولين مواد تسويقية وإرشادات عملية تساعدك على البداية بثقة.",
                  "If you are an active, trustworthy student with strong communication skills and a genuine willingness to learn, we encourage you to apply. Accepted ambassadors receive practical resources and guidance from day one.",
                )}
              </p>
              <Link className="recruit-btn" href={applyHref}>
                {t("ابدأ طلبك الآن", "Start Your Application")}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="recruit-section recruit-section-alt">
        <div className="recruit-wrap">
          <div className="recruit-section-head">
            <span className="recruit-eyebrow">
              {t("الأسئلة الشائعة", "FAQ")}
            </span>
            <h2>
              {t(
                "إجابات واضحة على أكثر الأسئلة تكرارًا",
                "Clear answers before you apply",
              )}
            </h2>
          </div>

          <div className="recruit-faq-list">
            {faqs.map((item) => (
              <details key={item.q}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="recruit-section">
        <div className="recruit-wrap">
          <div className="recruit-cta-band">
            <div>
              <h2>
                {t(
                  "جاهز لتمثيل أكاديمية المنصور في جامعتك؟",
                  "Ready to represent El Mansour Academy on your campus?",
                )}
              </h2>
              <p>
                {t(
                  "يستغرق التقديم من 3 إلى 5 دقائق فقط. قدّم طلبك الآن وسيتواصل معك فريق المراجعة.",
                  "The application takes about 3–5 minutes. Submit your profile today and track your status securely.",
                )}
              </p>
            </div>
            <div className="recruit-hero-actions">
              <Link className="recruit-btn" href={applyHref}>
                {t("قدّم الآن", "Apply Now")}
              </Link>
              <Link
                className="recruit-btn-outline"
                href={statusHref}
                style={{
                  background: "rgba(255,255,255,0.1)",
                  color: "#ffffff",
                  borderColor: "rgba(255,255,255,0.3)",
                }}
              >
                {t("متابعة حالة طلب سابق", "Check Application Status")}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </RecruitmentShell>
  );
}
