import Link from "next/link";
import { and, count, countDistinct, desc, eq, inArray } from "drizzle-orm";
import { getDb, getClient } from "../../../db";
import {
  admins,
  assignments,
  assignmentAttempts,
  auditLogs,
  courseReviews,
  courses,
  enrollments,
  quizzes,
  quizAttempts,
  students,
} from "../../../db/schema";
import { requireControlAdmin } from "../control-access";
import ControlPageHeader from "../page-header";

export const dynamic = "force-dynamic";

export default async function ControlDashboardPage() {
  const admin = await requireControlAdmin();
  const db = getDb();
  const courseScope =
    admin.role === "instructor"
      ? eq(courses.instructorId, admin.id)
      : undefined;
  const managesPlatform =
    admin.role === "super_admin" || admin.role === "admin";
  const moderatesContent = managesPlatform || admin.role === "content_editor";

  const [
    courseRows,
    publishedRows,
    studentRows,
    enrollmentRows,
    assignmentRows,
    quizRows,
    pendingAssignmentRows,
    pendingQuizRows,
    reviewRows,
    activity,
  ] = await Promise.all([
    db.select({ value: count() }).from(courses).where(courseScope),
    db
      .select({ value: count() })
      .from(courses)
      .where(and(courseScope, eq(courses.published, true))),
    managesPlatform
      ? db.select({ value: count() }).from(students)
      : db
          .select({ value: countDistinct(enrollments.studentId) })
          .from(enrollments)
          .innerJoin(courses, eq(enrollments.courseId, courses.id))
          .where(
            and(
              courseScope,
              inArray(enrollments.status, ["active", "completed"]),
            ),
          ),
    db
      .select({ value: count() })
      .from(enrollments)
      .innerJoin(courses, eq(enrollments.courseId, courses.id))
      .where(
        and(courseScope, inArray(enrollments.status, ["active", "completed"])),
      ),
    db
      .select({ value: count() })
      .from(assignments)
      .innerJoin(courses, eq(assignments.courseId, courses.id))
      .where(courseScope),
    db
      .select({ value: count() })
      .from(quizzes)
      .innerJoin(courses, eq(quizzes.courseId, courses.id))
      .where(courseScope),
    db
      .select({ value: count() })
      .from(assignmentAttempts)
      .innerJoin(
        assignments,
        eq(assignmentAttempts.assignmentId, assignments.id),
      )
      .innerJoin(courses, eq(assignments.courseId, courses.id))
      .where(and(courseScope, eq(assignmentAttempts.status, "submitted"))),
    db
      .select({ value: count() })
      .from(quizAttempts)
      .innerJoin(quizzes, eq(quizAttempts.quizId, quizzes.id))
      .innerJoin(courses, eq(quizzes.courseId, courses.id))
      .where(and(courseScope, eq(quizAttempts.status, "submitted"))),
    moderatesContent
      ? db
          .select({ value: count() })
          .from(courseReviews)
          .where(eq(courseReviews.status, "pending"))
      : Promise.resolve([{ value: 0 }]),
    managesPlatform
      ? db
          .select({
            id: auditLogs.id,
            action: auditLogs.action,
            entityType: auditLogs.entityType,
            createdAt: auditLogs.createdAt,
            adminName: admins.fullName,
          })
          .from(auditLogs)
          .leftJoin(admins, eq(auditLogs.adminId, admins.id))
          .orderBy(desc(auditLogs.createdAt))
          .limit(6)
      : Promise.resolve([]),
  ]);

  const number = (rows: { value: number }[]) => Number(rows[0]?.value ?? 0);
  const courseCount = number(courseRows);
  const pendingGrading =
    number(pendingAssignmentRows) + number(pendingQuizRows);
  const assessmentCount = number(assignmentRows) + number(quizRows);
  const stats = [
    {
      label: "إجمالي الكورسات",
      value: courseCount,
      detail: `${number(publishedRows)} منشور`,
      tone: "navy",
    },
    {
      label: managesPlatform ? "الطلاب المسجلون" : "طلاب كورساتك",
      value: number(studentRows),
      detail: "حساب موثق",
      tone: "blue",
    },
    {
      label: "الاشتراكات النشطة",
      value: number(enrollmentRows),
      detail: "صلاحية وصول",
      tone: "green",
    },
    {
      label: "التقييمات التعليمية",
      value: assessmentCount,
      detail: `${number(assignmentRows)} واجب · ${number(quizRows)} اختبار`,
      tone: "purple",
    },
    {
      label: "بانتظار التصحيح",
      value: pendingGrading,
      detail: pendingGrading ? "تحتاج مراجعتك" : "كل المحاولات مكتملة",
      tone: "orange",
    },
    ...(moderatesContent
      ? [
          {
            label: "تقييمات للمراجعة",
            value: number(reviewRows),
            detail: "قبل النشر على الموقع",
            tone: "rose",
          },
        ]
      : []),
  ];
  const [queue] =
    admin.role === "super_admin"
      ? await getClient()`select
 (select count(*) from (select distinct on (teacher) status from teaching_bios order by teacher,id desc)b where status='pending') profiles,
 (select count(*) from teaching_report where fees is null) missing,
 count(*) filter(where kind='content') content,count(*) filter(where kind='price') price,count(*) filter(where kind='promo') promo from teaching_requests where status='pending'`
      : [];
  const quickLinks = getQuickLinks(admin.role);

  return (
    <>
      <ControlPageHeader
        eyebrow="مركز القيادة"
        title={`أهلًا، ${admin.fullName.split(/\s+/)[0]}`}
        description="تابع حالة المنصة وانتقل مباشرة إلى المهمة التي تريد تنفيذها."
        actions={
          <>
            {admin.role === "super_admin" && (
              <Link
                className="control-secondary-action"
                href="/control/teaching"
              >
                المحاضرون والتسويات
              </Link>
            )}
            <Link className="control-primary-action" href="/control/courses">
              إدارة الكورسات
            </Link>
          </>
        }
      />

      {queue && (
        <section className="control-dashboard-card">
          <h2>تحتاج قرارك</h2>
          <div className="control-quick-grid">
            {[
              [
                "الملفات العامة",
                queue.profiles,
                "teaching?tab=people&publication=pending",
              ],
              [
                "محتوى الكورسات",
                queue.content,
                "teaching?tab=requests&status=pending&kind=content",
              ],
              [
                "الأسعار",
                queue.price,
                "teaching?tab=requests&status=pending&kind=price",
              ],
              [
                "أكواد الخصم",
                queue.promo,
                "teaching?tab=requests&status=pending&kind=promo",
              ],
              ["التصحيح", pendingGrading, "grading"],
              [
                "رسوم غير موثقة",
                queue.missing,
                "teaching?tab=reconcile&status=missing_fee",
              ],
            ].map(([name, value, target]) => (
              <Link key={target} href={"/control/" + target}>
                <span>{value}</span>
                <b>{name}</b>
              </Link>
            ))}
          </div>
        </section>
      )}
      <section className="control-stat-grid" aria-label="ملخص المنصة">
        {stats.map((stat) => (
          <article
            key={stat.label}
            className={`control-stat-card ${stat.tone}`}
          >
            <div>
              <span>{stat.label}</span>
              <strong>{stat.value.toLocaleString("ar-EG")}</strong>
              <small>{stat.detail}</small>
            </div>
            <i aria-hidden="true" />
          </article>
        ))}
      </section>

      <section className="control-dashboard-grid">
        <article className="control-dashboard-card quick-actions-card">
          <header>
            <div>
              <span>اختصارات</span>
              <h2>ابدأ مهمة جديدة</h2>
            </div>
          </header>
          <div className="control-quick-grid">
            {quickLinks.map((item) => (
              <Link href={item.href} key={item.href}>
                <span>{item.mark}</span>
                <div>
                  <b>{item.title}</b>
                  <small>{item.description}</small>
                </div>
                <i>←</i>
              </Link>
            ))}
          </div>
        </article>

        <article className="control-dashboard-card activity-card">
          <header>
            <div>
              <span>{managesPlatform ? "المتابعة" : "مساحة عملك"}</span>
              <h2>{managesPlatform ? "آخر العمليات" : "ملخص الصلاحيات"}</h2>
            </div>
            {managesPlatform && <Link href="/control/audit">عرض الكل</Link>}
          </header>
          {managesPlatform ? (
            <div className="control-activity-list">
              {activity.map((item) => (
                <div key={item.id}>
                  <i />
                  <div>
                    <b>
                      {actionLabel(item.action)} {entityLabel(item.entityType)}
                    </b>
                    <small>
                      {item.adminName || "حساب محذوف"} ·{" "}
                      {formatDate(item.createdAt)}
                    </small>
                  </div>
                </div>
              ))}
              {!activity.length && (
                <div className="control-empty-state">
                  <span>✓</span>
                  <b>لا توجد عمليات مسجلة بعد</b>
                  <small>ستظهر هنا التغييرات الإدارية الجديدة.</small>
                </div>
              )}
            </div>
          ) : (
            <div className="control-role-summary">
              <span>✓</span>
              <h3>حسابك جاهز للعمل</h3>
              <p>
                تظهر لك الأقسام التي يسمح بها دورك فقط، وتُطبق الصلاحيات مرة
                أخرى داخل كل طلب إلى الخادم.
              </p>
            </div>
          )}
        </article>
      </section>
    </>
  );
}

function getQuickLinks(role: string) {
  const links = [
    {
      href: "/control/courses",
      mark: "ك",
      title: "الكورسات والمحاضرات",
      description: "إضافة كورس أو محاضرة وتعديل المحتوى",
    },
    {
      href: "/control/assignments",
      mark: "و",
      title: "الواجبات",
      description: "إنشاء واجبات وأسئلة وموعد نشر",
    },
    {
      href: "/control/quizzes",
      mark: "خ",
      title: "الاختبارات",
      description: "إعداد الوقت والمحاولات والأسئلة",
    },
    {
      href: "/control/announcements",
      mark: "إ",
      title: "الإعلانات",
      description: "إرسال تحديثات للطلاب",
    },
  ];
  if (["super_admin", "admin"].includes(role)) {
    links.splice(
      1,
      0,
      {
        href: "/control/students",
        mark: "ط",
        title: "الطلاب والاشتراكات",
        description: "إدارة الحسابات وصلاحيات الكورسات",
      },
      {
        href: "/control/ambassadors/applications",
        mark: "س",
        title: "طلبات السفراء",
        description: "مراجعة المتقدمين وتقييمهم",
      },
    );
  }
  if (role === "super_admin") {
    links.splice(2, 0, {
      href: "/control/teaching",
      mark: "م",
      title: "المحاضرون والتسويات",
      description: "الموافقات، التحصيل، والإقفال الشهري",
    });
  }
  return links;
}

function actionLabel(action: string) {
  const map: Record<string, string> = {
    create: "إضافة",
    update: "تعديل",
    delete: "حذف",
    grant: "منح",
    revoke: "سحب",
    grade: "تصحيح",
    grant_student_access: "منح صلاحية",
    revoke_student_access: "سحب صلاحية",
    recruitment_status_transition: "تحديث حالة طلب سفير",
    recruitment_accept_and_provision: "قبول وتفعيل سفير",
    recruitment_evaluation_updated: "تحديث تقييم متقدم",
    recruitment_note_added: "إضافة ملاحظة داخلية",
    recruitment_settings_updated: "تحديث إعدادات السفراء",
    recruitment_csv_export: "تصدير طلبات السفراء",
  };
  if (map[action]) return map[action];
  if (action.startsWith("campus_"))
    return "عملية سفراء · " + action.replace("campus_", "");
  return action;
}

function entityLabel(entity: string) {
  return (
    (
      {
        course: "كورس",
        student: "طالب",
        enrollment: "اشتراك",
        assignment: "واجب",
        quiz: "اختبار",
        admin: "حساب إدارة",
        announcement: "إعلان",
        review: "تقييم",
        campus: "برنامج السفراء",
        ambassador_application: "طلب سفير",
      } as Record<string, string>
    )[entity] ?? entity
  );
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("ar-EG", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Cairo",
  }).format(value);
}
