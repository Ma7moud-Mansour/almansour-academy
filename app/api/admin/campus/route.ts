import { requireApiAdmin } from "@/app/admin-auth";
import { getClient } from "@/db";
import { enforceRateLimit } from "@/app/rate-limit";
import { failure, readBody } from "@/app/campus/http";
import { manage } from "@/app/campus/management";
import { sendCampusEmail } from "@/app/verification-email";
export async function POST(request: Request) {
  const admin = await requireApiAdmin();
  if (admin instanceof Response) return admin;
  const limit = enforceRateLimit(
    request,
    "campus-admin",
    String(admin.id),
    100,
    60000,
  );
  if (limit) return limit;
  try {
    const body = await readBody(request);
    const result = await getClient().begin(async (tx) => {
      const action = String(body.action).trim();
      if (admin.role !== "super_admin") {
        if (["confirm", "refund", "voidOrder"].includes(action)) {
          const [mapped] =
            await tx`select 1 from teaching_sales where receipt=${Number(body.id)}`;
          if (mapped) return null;
        }
        if (["profile", "policy", "semester"].includes(action)) {
          const [mapped] = await tx`select 1 from teaching_courses limit 1`;
          if (mapped) return null;
        }
      }
      return manage(tx, admin.id, body);
    });
    if (!result)
      return Response.json(
        { error: "يتطلب صلاحية مدير المنصة" },
        { status: 403 },
      );
    let warning = "";
    if (
      result.notifyStudent &&
      process.env.RESEND_API_KEY &&
      process.env.RESEND_FROM_EMAIL
    ) {
      try {
        const [s] =
          await getClient()`select email from students where id=${result.notifyStudent}`;
        await sendCampusEmail(s.email, String(body.status));
      } catch {
        warning =
          "Saved. Email delivery failed. The in-app notification is available.";
      }
    }
    return Response.json(
      { ok: true, message: result.message ?? warning },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    return failure(e);
  }
}
