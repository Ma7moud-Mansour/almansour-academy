import Link from "next/link";
import { redirect } from "next/navigation";
import { getClient } from "@/db";
import { getStudent } from "@/app/student-session";
import {
  Frame,
  localLink,
  language,
  translate,
  type Query,
} from "@/app/campus/ui";
import { ActionForm } from "@/app/campus/form";
export const metadata = { robots: { index: false, follow: false } };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const q = await searchParams,
    l = language(q),
    t = translate(l),
    token =
      typeof q.invite === "string" && /^[a-f0-9]{64}$/.test(q.invite)
        ? q.invite
        : "";
  const path = "/ambassadors/apply" + (token ? "?invite=" + token : "");
  const student = await getStudent();
  if (!student)
    redirect("/signin?next=" + encodeURIComponent(localLink(path, l)));
  const [a] =
    await getClient()`select status from campus_applications where student_id=${student.id}`;
  if (a?.status === "approved") redirect(localLink("/ambassador/dashboard", l));
  const statuses: Record<string, string> = {
    submitted: t("تم الإرسال", "Submitted"),
    waitlisted: t("قائمة الانتظار", "Waitlisted"),
    review: t("قيد المراجعة", "Under review"),
    rejected: t("تم الرفض", "Rejected"),
  };
  return (
    <Frame l={l} path={path}>
      <h1>
        {token
          ? t("قبول دعوة السفير", "Accept your invitation")
          : t("طلب الانضمام للبرنامج", "Ambassador application")}
      </h1>
      {a && !token ? (
        <section className="campus-card">
          <h2>{t("حالة طلبك", "Application status")}</h2>
          <p>{statuses[a.status]}</p>
        </section>
      ) : (
        <section className="campus-panel">
          <h2>{t("بيانات حساب الطالب", "Your student account")}</h2>
          <div className="campus-grid">
            {[
              [t("الاسم", "Name"), student.fullName],
              [t("البريد", "Email"), student.email],
              [t("رقم الهاتف", "Phone"), student.phone],
              [t("الجامعة", "University"), student.university],
              [t("الكلية", "Faculty"), student.faculty],
              [t("السنة", "Academic year"), student.studyYear],
            ].map(([k, v]) => (
              <div key={k}>
                <small>{k}</small>
                <p>{v}</p>
              </div>
            ))}
          </div>
          <Link href="/account">
            {t("تعديل بيانات الحساب", "Edit account details")}
          </Link>
          <ActionForm
            action="apply"
            en={l === "en"}
            label={
              token
                ? t("اقبل الدعوة", "Accept invitation")
                : t("إرسال الطلب", "Submit application")
            }
            hidden={{ token }}
          >
            {!token && (
              <>
                <label>
                  {t("رقم واتساب", "WhatsApp number")}
                  <input
                    type="tel"
                    name="whatsapp"
                    required
                    defaultValue={student.phone}
                    maxLength={20}
                  />
                </label>
                <label>
                  {t(
                    "خبرتك في الأنشطة الطلابية (اختياري)",
                    "Student activity experience (optional)",
                  )}
                  <textarea name="experience" maxLength={1000} />
                </label>
                <label>
                  {t("حسابات التواصل (اختياري)", "Social profiles (optional)")}
                  <input name="social" maxLength={500} />
                </label>
                <label>
                  {t(
                    "أين ستشارك الكورسات؟",
                    "Which marketing channels will you use?",
                  )}
                  <textarea name="channels" required maxLength={500} />
                </label>
                <label>
                  {t(
                    "لماذا تريد تمثيل الأكاديمية؟",
                    "Why do you want to represent the academy?",
                  )}
                  <textarea name="motivation" required maxLength={1500} />
                </label>
              </>
            )}
            <Link
              target="_blank"
              href={localLink("/ambassadors", l) + "#terms"}
            >
              {t("اقرأ شروط البرنامج", "Read the program terms")}
            </Link>
            <label>
              <input type="checkbox" name="terms" value="yes" required />
              {t(
                "قرأت الشروط وأوافق عليها",
                "I have read and accept the program terms",
              )}
            </label>
          </ActionForm>
        </section>
      )}
    </Frame>
  );
}
