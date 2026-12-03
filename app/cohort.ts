import { CONTACT_PHONE } from "./seo";

export function getUpcomingCourse() {
  const title = process.env.UPCOMING_COURSE_TITLE?.trim();
  const audience = process.env.UPCOMING_COURSE_AUDIENCE?.trim();
  const outcome = process.env.UPCOMING_COURSE_OUTCOME?.trim();
  return title && audience && outcome ? { title, audience, outcome } : null;
}

export function whatsappBookingLink(courseName?: string) {
  const message = courseName ? `عايز أسأل عن حجز الدفعة الجاية لكورس ${courseName}.` : "عايز أسأل عن كورسات الدفعة الجاية ومواعيد الحجز.";
  return `https://wa.me/${CONTACT_PHONE.slice(1)}?text=${encodeURIComponent(message)}`;
}
