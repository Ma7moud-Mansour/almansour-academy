import { requireValue } from "../campus/rules.ts";

export const fields = {
  name: ["الاسم المعروض", "Display name", 160],
  headline: ["المسمى المهني أو الأكاديمي", "Professional headline", 140],
  field: ["التخصص الرئيسي", "Specialization", 100],
  intro: ["مقدمة قصيرة", "Introduction", 320],
  skills: ["المهارات (افصل بينها بفاصلة)", "Skills (comma separated)", 600],
  about: ["نبذة عن المحاضر", "About", 5000],
  academic: ["الخلفية الأكاديمية", "Academic background", 1200],
  qualifications: ["المؤهلات", "Qualifications", 1200],
  experience: ["الخبرة المهنية", "Professional experience", 1600],
  teaching: ["خبرة التدريس", "Teaching experience", 1600],
  linkedin: ["LinkedIn", "LinkedIn", 500],
  github: ["GitHub", "GitHub", 500],
  website: ["الموقع الشخصي", "Website", 500],
} as const;
export type Key = keyof typeof fields;
export type Bio = Record<Key, string>;
export const keys = Object.keys(fields) as Key[];
export const required: Key[] = ["name", "headline", "field", "intro"];
export const links: Key[] = ["linkedin", "github", "website"];
export const sections: Key[] = [
  "about",
  "academic",
  "qualifications",
  "experience",
  "teaching",
];
export const statuses: Record<string, [string, string]> = {
  draft: ["مسودة", "Draft"],
  pending: ["قيد المراجعة", "Pending review"],
  approved: ["معتمد", "Approved"],
  changes: ["مطلوب تعديل", "Changes required"],
  rejected: ["مرفوض", "Rejected"],
  none: ["غير مُعدّ", "Not started"],
};
export function completion(b: Bio, photo: boolean) {
  return Math.round(
    (100 * (keys.filter((k) => b[k].trim()).length + Number(photo))) /
      (keys.length + 1),
  );
}
export function skills(value: string) {
  return [
    ...new Set(
      value
        .split(/[,،\n]/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
}
export function validLink(k: Key, value: string) {
  if (!/^https:\/\/[^\s\\]+$/i.test(value) || !URL.canParse(value))
    return false;
  const u = new URL(value);
  if (u.username || u.password || u.port || !u.hostname.includes("."))
    return false;
  if (k === "website")
    return !/(^|\.)(localhost|local|internal|\d+)\.?$/i.test(u.hostname);
  const domain = k === "github" ? "github.com" : "linkedin.com";
  return u.hostname === domain || u.hostname === "www." + domain;
}
export function textValue(value: unknown, max: number) {
  requireValue(
    typeof value === "string" &&
      value.length <= max &&
      !/[\p{Cc}\u202a-\u202e\u2066-\u2069<>]/u.test(
        value.replace(/[\r\n\t]/g, ""),
      ),
    "نص غير صالح أو أطول من الحد المسموح · Invalid text or length",
  );
  return value.trim();
}
export function readBio(input: unknown, submit: boolean): Bio {
  requireValue(
    input &&
      typeof input === "object" &&
      !Array.isArray(input) &&
      Object.keys(input).every((k) => Object.hasOwn(fields, k)),
    "Invalid profile fields",
  );
  const data = input as Record<string, unknown>;
  const result = {} as Bio;
  for (const k of keys) {
    const v = textValue(data[k] ?? "", fields[k][2]);
    if (submit && required.includes(k))
      requireValue(v, "Required · " + fields[k][0]);
    if (v && links.includes(k))
      requireValue(validLink(k, v), "Invalid HTTPS URL · " + fields[k][0]);
    result[k] = v;
  }
  const list = skills(result.skills);
  requireValue(
    list.length <= 24 && list.every((s) => s.length <= 60),
    "24 مهارة كحد أقصى · Up to 24 skills, 60 characters each",
  );
  result.skills = textValue(list.join(", "), fields.skills[2]);
  return result;
}
export function slugBase(name: string) {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9ء-ي]+/g, "-")
    .slice(0, 75)
    .replace(/^-|-$/g, "");
}
export type Options = {
  slug: string;
  visible: boolean;
  featured: boolean;
  founder: boolean;
  priority: number;
  show_students: boolean;
  show_links: boolean;
};
export type PublicBio = Bio &
  Pick<Options, "slug" | "featured" | "founder"> & {
    photo: string;
    courseCount: number;
    students: number | null;
  };
export function publicFields(b: Bio, showLinks: boolean) {
  const data = {} as Bio;
  for (const key of keys) {
    const value = b[key] || "";
    data[key] =
      links.includes(key) && (!showLinks || !validLink(key, value))
        ? ""
        : value;
  }
  return data;
}
