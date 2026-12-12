export type RecruitmentLang = "ar" | "en";

export const APPLICATION_STATUSES = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "SHORTLISTED",
  "ADDITIONAL_INFORMATION_REQUIRED",
  "INTERVIEW_REQUIRED",
  "ACCEPTED",
  "REJECTED",
  "WITHDRAWN",
  "ARCHIVED",
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const ACADEMIC_YEARS = [
  { value: "foundation", ar: "سنة إعدادية / تمهيدية", en: "Foundation Year" },
  { value: "year_1", ar: "الفرقة الأولى", en: "First Year" },
  { value: "year_2", ar: "الفرقة الثانية", en: "Second Year" },
  { value: "year_3", ar: "الفرقة الثالثة", en: "Third Year" },
  { value: "year_4", ar: "الفرقة الرابعة", en: "Fourth Year" },
  { value: "year_5_plus", ar: "الفرقة الخامسة أو أعلى", en: "Fifth Year or Above" },
] as const;

export type AcademicYear = (typeof ACADEMIC_YEARS)[number]["value"];

export const ESTIMATED_REACH_OPTIONS = [
  { value: "under_50", ar: "أقل من 50 طالبًا", en: "Less than 50" },
  { value: "50_100", ar: "50 – 100 طالب", en: "50–100" },
  { value: "101_300", ar: "101 – 300 طالب", en: "101–300" },
  { value: "301_500", ar: "301 – 500 طالب", en: "301–500" },
  { value: "over_500", ar: "أكثر من 500 طالب", en: "More than 500" },
] as const;

export type EstimatedReach = (typeof ESTIMATED_REACH_OPTIONS)[number]["value"];

export const MARKETING_CHANNELS = [
  { value: "whatsapp", ar: "واتساب", en: "WhatsApp" },
  { value: "telegram", ar: "تيليجرام", en: "Telegram" },
  { value: "facebook", ar: "فيسبوك", en: "Facebook" },
  { value: "instagram", ar: "إنستغرام", en: "Instagram" },
  { value: "tiktok", ar: "تيك توك", en: "TikTok" },
  { value: "university_communities", ar: "مجتمعات الجامعة", en: "University Communities" },
  { value: "direct_communication", ar: "التواصل المباشر", en: "Direct Communication" },
  { value: "student_activities", ar: "الأنشطة الطلابية", en: "Student Activities" },
  { value: "other", ar: "أخرى", en: "Other" },
] as const;

export type MarketingChannel = (typeof MARKETING_CHANNELS)[number]["value"];

export const GROUP_PLATFORMS = [
  { value: "whatsapp", ar: "واتساب", en: "WhatsApp" },
  { value: "telegram", ar: "تيليجرام", en: "Telegram" },
  { value: "facebook", ar: "فيسبوك", en: "Facebook" },
  { value: "discord", ar: "ديسكورد", en: "Discord" },
  { value: "other", ar: "منصة أخرى", en: "Other" },
] as const;

export const WEEKLY_AVAILABILITY_OPTIONS = [
  { value: "under_2h", ar: "أقل من ساعتين أسبوعيًا", en: "Less than 2 hours" },
  { value: "2_4h", ar: "2 – 4 ساعات أسبوعيًا", en: "2–4 hours" },
  { value: "5_7h", ar: "5 – 7 ساعات أسبوعيًا", en: "5–7 hours" },
  { value: "8h_plus", ar: "8 ساعات أو أكثر أسبوعيًا", en: "8 hours or more" },
] as const;

export type WeeklyAvailability =
  (typeof WEEKLY_AVAILABILITY_OPTIONS)[number]["value"];

export const UNIVERSITY_CATEGORIES = [
  { value: "public", ar: "جامعة حكومية", en: "Public University" },
  { value: "national", ar: "جامعة أهلية", en: "National University" },
  { value: "private", ar: "جامعة خاصة", en: "Private University" },
  { value: "technological", ar: "جامعة تكنولوجية", en: "Technological University" },
  { value: "institute", ar: "معهد عالٍ / أكاديمية", en: "Higher Institute / Academy" },
] as const;

export const EGYPTIAN_GOVERNORATES = [
  { ar: "القاهرة", en: "Cairo" },
  { ar: "الجيزة", en: "Giza" },
  { ar: "الإسكندرية", en: "Alexandria" },
  { ar: "الدقهلية", en: "Dakahlia" },
  { ar: "الشرقية", en: "Sharqia" },
  { ar: "القليوبية", en: "Qalyubia" },
  { ar: "الغربية", en: "Gharbia" },
  { ar: "المنوفية", en: "Monufia" },
  { ar: "البحيرة", en: "Beheira" },
  { ar: "كفر الشيخ", en: "Kafr El Sheikh" },
  { ar: "دمياط", en: "Damietta" },
  { ar: "بورسعيد", en: "Port Said" },
  { ar: "الإسماعيلية", en: "Ismailia" },
  { ar: "السويس", en: "Suez" },
  { ar: "الفيوم", en: "Fayoum" },
  { ar: "بني سويف", en: "Beni Suef" },
  { ar: "المنيا", en: "Minya" },
  { ar: "أسيوط", en: "Assiut" },
  { ar: "سوهاج", en: "Sohag" },
  { ar: "قنا", en: "Qena" },
  { ar: "الأقصر", en: "Luxor" },
  { ar: "أسوان", en: "Aswan" },
  { ar: "البحر الأحمر", en: "Red Sea" },
  { ar: "مطروح", en: "Matrouh" },
  { ar: "الوادي الجديد", en: "New Valley" },
  { ar: "شمال سيناء", en: "North Sinai" },
  { ar: "جنوب سيناء", en: "South Sinai" },
] as const;

export const MINDSET_QUESTIONS = [
  {
    key: "why_ambassador",
    minLength: 20,
    maxLength: 600,
    ar: "لماذا ترغب في أن تصبح سفيرًا لأكاديمية المنصور؟",
    en: "Why would you like to become an El Mansour Ambassador?",
    placeholderAr: "شاركنا دوافعك وما تتمنى تحقيقه مع زملائك في الجامعة...",
    placeholderEn: "Share your motivation and what you hope to build with students at your university...",
  },
  {
    key: "promote_programming_course",
    minLength: 20,
    maxLength: 700,
    ar: "لو طُلب منك الترويج لكورس برمجة لطلاب جامعتك، كيف ستبدأ وتنفّذ ذلك؟",
    en: "If you were asked to promote a programming course to students at your university, how would you approach it?",
    placeholderAr: "اذكر خطوتين أو ثلاث خطوات عملية تناسب طلاب كليتك...",
    placeholderEn: "Outline 2–3 practical steps tailored to students in your faculty...",
  },
  {
    key: "handle_price_objection",
    minLength: 20,
    maxLength: 600,
    ar: "لو أخبرك أحد الطلاب أن سعر الكورس مرتفع، كيف سترد عليه؟",
    en: "If a student told you that a course was too expensive, how would you respond?",
    placeholderAr: "كيف توضّح القيمة التعليمية بصدق ومهنية دون مبالغة؟",
    placeholderEn: "How would you communicate the value honestly and professionally?",
  },
  {
    key: "needed_subjects",
    minLength: 10,
    maxLength: 500,
    ar: "ما المواد أو الكورسات التي تعتقد أن طلاب جامعتك يحتاجونها أكثر من غيرها؟",
    en: "Which subjects or courses do you believe students at your university need the most?",
    placeholderAr: "مثال: برمجة، هياكل بيانات، قواعد بيانات، أو مواد تخصصية...",
    placeholderEn: "Example: programming, data structures, databases, or faculty-specific tracks...",
  },
] as const;

export type MindsetQuestionKey = (typeof MINDSET_QUESTIONS)[number]["key"];

export const REQUIRED_AGREEMENTS = [
  {
    key: "accurateInformation",
    ar: "أُقرّ بأن جميع المعلومات المقدّمة في هذا الطلب دقيقة وصحيحة.",
    en: "All submitted information is accurate.",
  },
  {
    key: "noGuaranteedAcceptance",
    ar: "أُدرك أن تقديم الطلب لا يضمن القبول، وأن جميع الطلبات تخضع لمراجعة فريق الأكاديمية.",
    en: "Submission does not guarantee acceptance.",
  },
  {
    key: "professionalRepresentation",
    ar: "ألتزم بتمثيل أكاديمية المنصور بمهنية واحترام داخل المجتمع الجامعي وعبر المنصات الرقمية.",
    en: "Ambassadors must represent El Mansour Academy professionally.",
  },
  {
    key: "noSpamOrMisleadingClaims",
    ar: "ألتزم بعدم استخدام الرسائل المزعجة (Spam) أو الإعلانات المضللة أو الوعود غير الحقيقية.",
    en: "Spam, misleading advertising, and false promises are prohibited.",
  },
  {
    key: "noUnauthorizedPricing",
    ar: "أُدرك أنه لا يحق للسفراء تعديل أسعار الكورسات أو تقديم خصومات غير معتمدة من الأكاديمية.",
    en: "Ambassadors cannot modify course prices or unauthorized discounts.",
  },
  {
    key: "privacyProcessingConsent",
    ar: "أوافق على معالجة بيانات طلبي لأغراض التقييم والتوظيف في برنامج السفراء وفقًا لسياسة الخصوصية.",
    en: "Applicant information will be processed for recruitment purposes in accordance with the privacy notice.",
  },
  {
    key: "commercialTermsCommunicated",
    ar: "أُدرك أن شروط العمولات والصرف المعتمدة سيتم إبلاغي بها بوضوح قبل بدء المشاركة الفعلية في البرنامج.",
    en: "Commission and payment terms will be communicated before program participation.",
  },
] as const;

export type AgreementKey = (typeof REQUIRED_AGREEMENTS)[number]["key"];

export const STATUS_LABELS: Record<
  ApplicationStatus,
  { ar: string; en: string; tone: "neutral" | "info" | "warn" | "success" | "danger" }
> = {
  SUBMITTED: { ar: "تم الاستلام", en: "Submitted", tone: "info" },
  UNDER_REVIEW: { ar: "قيد المراجعة", en: "Under Review", tone: "info" },
  SHORTLISTED: { ar: "في القائمة المختصرة", en: "Shortlisted", tone: "warn" },
  ADDITIONAL_INFORMATION_REQUIRED: {
    ar: "مطلوب معلومات إضافية",
    en: "Additional Info Required",
    tone: "warn",
  },
  INTERVIEW_REQUIRED: {
    ar: "مطلوب مقابلة",
    en: "Interview Required",
    tone: "warn",
  },
  ACCEPTED: { ar: "مقبول", en: "Accepted", tone: "success" },
  REJECTED: { ar: "مرفوض", en: "Rejected", tone: "danger" },
  WITHDRAWN: { ar: "منسحب", en: "Withdrawn", tone: "neutral" },
  ARCHIVED: { ar: "مؤرشف", en: "Archived", tone: "neutral" },
};

export const CLASSIFICATION_LABELS: Record<
  string,
  { ar: string; en: string; tone: "neutral" | "info" | "warn" | "success" }
> = {
  PENDING_REVIEW: { ar: "بانتظار التقييم اليدوي", en: "Pending Manual Review", tone: "neutral" },
  STRONG_CANDIDATE: { ar: "مرشّح قوي (80–100)", en: "Strong Candidate (80–100)", tone: "success" },
  REQUIRES_REVIEW: { ar: "يحتاج مراجعة إضافية (60–79)", en: "Requires Further Review (60–79)", tone: "warn" },
  LOWER_PRIORITY: { ar: "أولوية أقل (أقل من 60)", en: "Lower Priority (<60)", tone: "info" },
};

export function labelForAcademicYear(value: string, lang: RecruitmentLang) {
  const found = ACADEMIC_YEARS.find((item) => item.value === value);
  return found ? found[lang] : value;
}

export function labelForReach(value: string, lang: RecruitmentLang) {
  const found = ESTIMATED_REACH_OPTIONS.find((item) => item.value === value);
  return found ? found[lang] : value;
}

export function labelForAvailability(value: string, lang: RecruitmentLang) {
  const found = WEEKLY_AVAILABILITY_OPTIONS.find((item) => item.value === value);
  return found ? found[lang] : value;
}

export function labelForChannel(value: string, lang: RecruitmentLang) {
  const found = MARKETING_CHANNELS.find((item) => item.value === value);
  return found ? found[lang] : value;
}

export function withLang(path: string, lang: RecruitmentLang) {
  const [base, hash] = path.split("#");
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}lang=${lang}${hash ? "#" + hash : ""}`;
}

export function academicYearToStudyYear(year: AcademicYear): number {
  switch (year) {
    case "foundation":
    case "year_1":
      return 1;
    case "year_2":
      return 2;
    case "year_3":
      return 3;
    case "year_4":
      return 4;
    case "year_5_plus":
      return 5;
  }
}
