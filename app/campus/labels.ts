const arabic: Record<string, string> = {
  "An order already exists. Reload and review it before replacing it.":
    "يوجد طلب سداد سابق. أعد تحميل الصفحة وراجع الطلب قبل استبداله.",
  credit: "إضافة رصيد",
  debit: "خصم رصيد",
  full_name: "الاسم",
  email: "البريد",
  phone: "الهاتف",
  study_year: "السنة الدراسية",
  faculty: "الكلية",
  motivation: "دافع الانضمام",
  channels: "قنوات التسويق",
  experience: "خبرة",
  terms: "الشروط",
  invitation: "الدعوة",
  submitted: "تم الإرسال",
  review: "قيد المراجعة",
  approved: "موافق عليه",
  rejected: "مرفوض",
  waitlisted: "قائمة الانتظار",
  active: "نشط",
  inactive: "غير نشط",
  suspended: "موقوف",
  pending: "قيد المراجعة",
  processing: "قيد التحويل",
  paid: "تم الصرف",
  cancelled: "ملغى",
  confirmed: "مؤكد",
  partial: "مسترد جزئيًا",
  refunded: "مسترد بالكامل",
  opening: "فتح المحفظة",
  commission: "عمولة",
  reversal: "عكس عمولة",
  release: "إتاحة عمولة",
  reserve: "حجز للسحب",
  unreserve: "فك حجز",
  adjustment: "تسوية",
  bonus: "مكافأة مالية",
  Bronze: "برونزي",
  Silver: "فضي",
  Gold: "ذهبي",
  Diamond: "ماسي",
  overall: "الترتيب العام",
  university: "الجامعة",
  semester: "الفصل الدراسي",
  day: "يوم",
  week: "أسبوع",
  month: "شهر",
  whatsapp: "واتساب",
  poster: "ملصق",
  social: "منشور اجتماعي",
  story: "قصة",
  video: "فيديو",
  description: "وصف الكورس",
  campaign: "حملة",
  branding: "هوية الأكاديمية",
  "First sale": "أول مبيعة",
  "Campus Champion": "بطل الجامعة",
  "Founding Ambassador": "سفير مؤسس",
  "Top Performer": "أفضل أداء",
  "Application approved · Your personal code is ready.":
    "تم قبول طلبك. كود الإحالة جاهز للمشاركة.",
  "Certificate issued": "صدرت شهادتك",
  "This promo code is unavailable for this purchase.":
    "هذا الكود غير متاح لهذا الاشتراك.",
  "Enter a valid EGP amount.": "أدخل مبلغًا صحيحًا بالجنيه.",
  "Invalid refund amount.": "راجع المبلغ المسترد وإجمالي السداد.",
  "Active ambassador access required.": "تحتاج إلى حساب سفير نشط.",
  "Check the payout method and destination.": "راجع طريقة السحب وعنوان الحساب.",
  "Amount exceeds available funds or is below the minimum.":
    "المبلغ يتجاوز الرصيد المتاح أو يقل عن الحد الأدنى للسحب.",
  "The administrator must configure the payout encryption key.":
    "خدمة السحب بانتظار تهيئة الإدارة.",
  "Review the current course price before ordering.":
    "راجع سعر الكورس الحالي قبل تأكيد الطلب.",
  "Course unavailable.": "الكورس غير متاح.",
  "You already have course access.": "لديك اشتراك في هذا الكورس بالفعل.",
  "Sign in to continue.": "سجّل الدخول للمتابعة.",
  "Invalid withdrawal transition.": "تغيّرت حالة السحب. راجع الطلب.",
  "Invalid application transition.": "راجع حالة طلب الانضمام.",
  "Enter a valid WhatsApp number.": "أدخل رقم واتساب صالحًا.",
  "Invitation unavailable for this account.":
    "هذه الدعوة غير متاحة لهذا الحساب.",
  "Missing or invalid text field.": "راجع الحقول المطلوبة وأطوال النصوص.",
  "The record has changed or contains an invalid value. Review it and retry.":
    "تغيّر السجل أو يحتوي على بيانات غير صالحة. راجع البيانات وأعد المحاولة.",
  "The request could not be completed. Please try again.":
    "تعذّر إكمال الطلب. أعد المحاولة.",
  "Request failed.": "تعذّر تنفيذ الطلب.",
  "Received amount differs from the order.":
    "المبلغ المستلم مختلف عن مبلغ الطلب.",
  "The reward requires qualifying sales past their holding period.":
    "يجب أن تتجاوز المبيعات المطلوبة فترة تعليق العمولة.",
  "Certificate milestone has not been met.":
    "لم يحقق السفير شرط إصدار الشهادة.",
  "Resolve the account status or balance before paying.":
    "راجع حالة السفير ورصيده قبل الصرف.",
  "Invalid image upload": "ملف الصورة غير صالح.",
};
export function label(value: string, en: boolean): string {
  if (en) return value;
  if (Object.hasOwn(arabic, value)) return arabic[value];
  if (/^\d+ successful sales$/.test(value))
    return value.split(" ")[0] + " مبيعات ناجحة";
  const parts = value.split(" · ");
  if (parts.length > 1) {
    const [head, ...rest] = parts;
    const prefix: Record<string, string> = {
      Application: "طلب الانضمام",
      Level: "المستوى",
      Achievement: "إنجاز",
      "Commission available": "عمولة متاحة",
      "Withdrawal submitted": "تم تقديم طلب السحب",
      "Reward fulfilled": "تم تنفيذ المكافأة",
    };
    return [
      prefix[head] ??
        head
          .replace(/^Confirmed sale #/, "مبيعة مؤكدة #")
          .replace(/^Withdrawal #/, "طلب سحب #"),
      ...rest.map((v) => label(v, en)),
    ].join(" · ");
  }
  return value.replace(/^Pending commission EGP /, "العمولة المعلّقة بالجنيه ");
}
