import { cookies } from "next/headers";
import { getClient } from "@/db";
import { quote } from "@/app/campus/finance";
import Checkout from "./checkout/client";

export default async function CourseCheckout({
  course,
  studentId,
  en = false,
  inline = false,
  catalogPrice,
  directEnrollment = false,
}: {
  course: { id: number; title: string };
  studentId: number;
  en?: boolean;
  inline?: boolean;
  catalogPrice?: number;
  directEnrollment?: boolean;
}) {
  const db = getClient();
  const [existing] = await db<
    {
      id: number;
      base: number;
      discount: number;
      due: number;
      promo_code: string | null;
      ambassador: number | null;
    }[]
  >`select id,base,discount,due,promo_code,ambassador_id as ambassador from campus_orders
    where student_id=${studentId} and course_id=${course.id}
      and status='pending' and expires>now()`;
  const raw = (await cookies()).get("campus_click")?.value;
  const click =
    raw && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(raw) ? raw : null;
  const { base, discount, due, ambassador } =
    existing ??
    (await db.begin((tx) => quote(tx, studentId, course.id, "", click)));
  return (
    <Checkout
      key={course.id}
      course={course.id}
      title={course.title}
      en={en}
      inline={inline}
      catalogPrice={existing ? undefined : catalogPrice}
      directEnrollment={directEnrollment && ambassador === null}
      initial={{ base, discount, due }}
      existing={
        existing ? { id: existing.id, code: existing.promo_code } : null
      }
    />
  );
}
