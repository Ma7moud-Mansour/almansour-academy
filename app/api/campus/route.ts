import { cookies } from "next/headers";
import { getClient } from "@/db";
import { getStudent } from "@/app/student-session";
import { enforceRateLimit } from "@/app/rate-limit";
import { apply } from "@/app/campus/onboarding";
import { quote, placeOrder, lockProfile } from "@/app/campus/finance";
import { requestWithdrawal, changeWithdrawal } from "@/app/campus/payout";
import { field, integer, money, requireValue, uuid } from "@/app/campus/rules";
import { failure, readBody } from "@/app/campus/http";
import { sendCampusEmail } from "@/app/verification-email";

export async function POST(request: Request) {
  const student = await getStudent();
  if (!student)
    return Response.json({ error: "Sign in to continue." }, { status: 401 });
  const id = student.id,
    limit = enforceRateLimit(request, "campus", String(id), 60, 60000);
  if (limit) return limit;
  try {
    const b = await readBody(request),
      action = field(b.action, 32);
    const rawClick = (await cookies()).get("campus_click")?.value;
    const click =
      rawClick && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(rawClick)
        ? rawClick
        : null;
    const result = await getClient().begin(async (tx) => {
      switch (action) {
        case "apply":
          await apply(tx, id, b);
          return {};
        case "quote": {
          const { base, discount, due } = await quote(
            tx,
            id,
            integer(b.course),
            field(b.code, 32, false),
            click,
          );
          return { base, discount, due };
        }
        case "order": {
            const order=await placeOrder(
              tx,
              id,
              integer(b.course),
              field(b.code, 32, false),
              click,
              integer(b.expected, 0),
              b.replacing ? integer(b.replacing) : undefined,
            );
            const [record]=await tx`select expires from campus_orders where id=${order}`;
            return {order,expires:record.expires};
          }
        case "withdraw": {
          requireValue(
            b.confirm === "yes",
            "Confirm your payout destination and amount.",
          );
          return {
            withdrawal: await requestWithdrawal(
              tx,
              id,
              money(b.amount),
              field(b.method, 12),
              field(b.destination, 100),
              uuid(b.key),
            ),
          };
        }
        case "cancel":
          await changeWithdrawal(tx, integer(b.id), "cancelled", id, "", "");
          return {};
        case "privacy":
          await lockProfile(tx, id, true);
          await tx`update campus_profiles set visible=${b.visible === "yes"} where student_id=${id}`;
          return {};
        default:
          throw new SyntaxError();
      }
    });
    if (
      action === "apply" &&
      b.token &&
      process.env.RESEND_API_KEY &&
      process.env.RESEND_FROM_EMAIL
    ) {
      try {
        await sendCampusEmail(student.email, "approved");
      } catch {
        return Response.json({
          ok: true,
          message:
            "Saved. Email delivery failed. The in-app notification is available.",
        });
      }
    }
    return Response.json({ ok: true, ...result });
  } catch (e) {
    return failure(e);
  }
}
