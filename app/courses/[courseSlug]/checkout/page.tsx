import { notFound, redirect } from "next/navigation";
import { getStudent } from "@/app/student-session";
import { getPublicCourse } from "@/app/public-content";
import { canAccessCourse } from "@/app/student-content";
import {
  Frame,
  language,
  localLink,
  translate,
  type Query,
} from "@/app/campus/ui";
import CourseCheckout from "../course-checkout";
export const metadata = { robots: { index: false, follow: false } };
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ courseSlug: string }>;
  searchParams: Promise<Query>;
}) {
  const { courseSlug } = await params,
    l = language(await searchParams),
    t = translate(l),
    path = "/courses/" + encodeURIComponent(courseSlug) + "/checkout";
  const student = await getStudent();
  if (!student)
    redirect("/signin?next=" + encodeURIComponent(localLink(path, l)));
  const course = await getPublicCourse(courseSlug);
  if (!course) notFound();
  if (await canAccessCourse(student, course.id))
    redirect("/learn/" + course.slug);
  return (
    <Frame l={l} path={path}>
      <h1>{t("طلب الاشتراك", "Course checkout")}</h1>
      <CourseCheckout en={l === "en"} course={course} studentId={student.id} />
    </Frame>
  );
}
