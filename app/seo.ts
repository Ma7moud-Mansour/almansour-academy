export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://elmansour.online").replace(/\/+$/, "");
export const SITE_NAME = "منصة المنصور";
export const DEFAULT_TITLE = "منصة المنصور | تعلم البرمجة والذكاء الاصطناعي";
export const DEFAULT_DESCRIPTION =
  "تعلم البرمجة والذكاء الاصطناعي لطلاب المرحلة الثانوية مع منصة المنصور من خلال محاضرات عملية وواجبات وكويزات ومتابعة مستمرة.";
export const CONTACT_PHONE = "+201099602388";

export function absoluteUrl(path = "/") {
  return new URL(path, `${SITE_URL}/`).toString();
}

export function truncateDescription(value: string, maximum = 160) {
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length <= maximum ? normalized : `${normalized.slice(0, maximum - 1).trimEnd()}…`;
}
