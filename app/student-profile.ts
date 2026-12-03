export const STUDY_YEARS = [1, 2, 3, 4, 5, 6, 7] as const;

export const EGYPTIAN_UNIVERSITIES = [
  "جامعة القاهرة", "جامعة عين شمس", "جامعة الإسكندرية", "جامعة المنصورة", "جامعة حلوان",
  "جامعة الزقازيق", "جامعة طنطا", "جامعة بنها", "جامعة المنوفية", "جامعة كفر الشيخ",
  "جامعة أسيوط", "جامعة سوهاج", "جامعة المنيا", "جامعة بني سويف", "جامعة الفيوم",
  "جامعة قناة السويس", "جامعة بورسعيد", "جامعة دمياط", "جامعة جنوب الوادي", "جامعة الأزهر",
] as const;

export type StudentProfileInput = {
  fullName: string;
  phone: string | null;
  studyYear: number | null;
  faculty: string | null;
  university: string | null;
};

export function parseStudentProfile(body: Record<string, unknown>): StudentProfileInput | { error: string } {
  const fullName = cleanStudentText(body.fullName);
  const phone = normalizeEgyptianPhone(body.phone) || null;
  const year = cleanStudentText(body.studyYear);
  const studyYear = year ? Number(year) : null;
  const faculty = cleanStudentText(body.faculty) || null;
  const university = cleanStudentText(body.university) || null;

  if (fullName.length < 5 || fullName.length > 160 || !fullName.includes(" ")) {
    return { error: "اكتب الاسم بالكامل بحد أقصى 160 حرفًا" };
  }
  if (phone && !isEgyptianPhone(phone)) return { error: "رقم الموبايل يجب أن يكون رقمًا مصريًا صحيحًا" };
  if (studyYear !== null && (!Number.isInteger(studyYear) || studyYear < 1 || studyYear > 7)) {
    return { error: "اختر السنة الجامعية" };
  }
  if (faculty && (faculty.length < 2 || faculty.length > 180)) return { error: "اكتب اسم الكلية" };
  if (university && (university.length < 2 || university.length > 180)) return { error: "اكتب اسم الجامعة" };

  return { fullName, phone, studyYear, faculty, university };
}

export function cleanStudentText(value: unknown) {
  return String(value ?? "").trim().replace(/\s+/g, " ");
}

export function normalizeEgyptianPhone(value: unknown) {
  return cleanStudentText(value).replace(/[\s()-]/g, "").replace(/^\+20/, "0");
}

export function isEgyptianPhone(value: string) {
  return /^01[0125]\d{8}$/.test(value);
}
