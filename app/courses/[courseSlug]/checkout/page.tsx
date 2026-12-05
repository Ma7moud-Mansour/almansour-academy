import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getStudent } from "@/app/student-session";
import { getPublicCourse } from "@/app/public-content";
import { canAccessCourse } from "@/app/student-content";
import { getClient } from "@/db";
import { quote } from "@/app/campus/finance";
import {
  Frame,
  language,
  localLink,
  translate,
  type Query,
} from "@/app/campus/ui";
import Checkout from "./client";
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
  const raw = (await cookies()).get("campus_click")?.value,
    click =
      raw && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(raw)
        ? raw
        : null;
  const [existing] =
    await getClient()`select id,base,discount,due from campus_orders where student_id=${student.id} and course_id=${course.id} and status='pending' and expires>now()`;
  const q =
    existing ??
    (await getClient().begin((tx) =>
      quote(tx, student.id, course.id, "", click),
    ));
  return (
    <Frame l={l} path={path}>
      <h1>{t("طلب الاشتراك", "Course checkout")}</h1>
      <Checkout
        en={l === "en"}
        title={course.title}
        course={course.id}
        existing={existing?.id ?? null}
        initial={{ base: q.base, due: q.due, discount: q.discount }}
      />
    </Frame>
  );
}
