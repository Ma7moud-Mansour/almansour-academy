import { timed, markRole, transaction } from "@/app/performance";
import { getClient } from "@/db";
import { getAdmin } from "@/app/admin-auth";
import { currentInstructor } from "@/app/teaching/session";
import { getStudent } from "@/app/student-session";
import { readBody, failure } from "@/app/campus/http";
import { enforceAccountLimit, enforceRateLimit } from "@/app/rate-limit";
import { run, audit, type Actor } from "@/app/teaching/service";
import { publicAction } from "@/app/teaching/public-profile";
import { report } from "@/app/teaching/reports";
import { field } from "@/app/campus/rules";
import { absoluteUrl } from "@/app/seo";
import { sendInstructorInvitation } from "@/app/verification-email";
const headers = { "Cache-Control": "private, no-store" };
export function POST(request: Request) {
  return timed("teaching.api", () => handle(request));
}
async function handle(request: Request) {
  try {
    const b = await readBody(request);
    // Invitation acceptance is completed only by the verified onboarding transaction.
    if (b.action === "accept" || b.action === "inspect")
      return Response.json(
        { error: "افتح رابط الدعوة لتأكيد بريدك وتفعيل العضوية." },
        { status: 403, headers },
      );
    let actor: Actor;
    if (b.context === "admin") {
      const admin = await getAdmin();
      if (admin?.role !== "super_admin")
        return new Response(null, { status: 403 });
      actor = { admin: admin.id };
    } else {
      const instructor = await currentInstructor();
      if (instructor) actor = { instructor: instructor.id };
      else {
        const s = await getStudent();
        if (!s) return new Response(null, { status: 401 });
        actor = { student: s.id };
      }
    }
    markRole(actor.admin ? "admin" : actor.instructor ? "instructor" : "student");
    const limit = enforceRateLimit(
      request,
      "teaching",
      JSON.stringify(actor),
      100,
      60000,
    );
    if (limit) return limit;
    if (actor.admin && (b.action === "invite" || b.action === "resend")) {
      const limited = enforceAccountLimit(
        "teaching-invite",
        String(actor.admin),
        20,
      );
      if (limited) return limited;
      const result = await getClient().begin((tx) => run(tx, actor, b));
      if (!("invite" in result) || typeof result.invite !== "string")
        throw new Error("Invitation unavailable");
      const { invite } = result;
      let emailed = false;
      try {
        await sendInstructorInvitation(
          String(result.recipient),
          String(result.instructorName),
          absoluteUrl(invite),
          String(result.expiresAt),
        );
        emailed = true;
      } catch {
        // The committed invitation remains available to the owner for manual delivery.
        console.warn("Instructor invitation mail delivery unconfirmed");
      }
      return Response.json({ invite, emailed }, { headers });
    }
    if (b.action === "export") {
      const limited = enforceAccountLimit(
        "teaching-export",
        JSON.stringify(actor),
        20,
      );
      if (limited) return limited;
    }
    return await transaction((acquired) => getClient().begin(async (tx) => {
      acquired();
      if (typeof b.action === "string" && b.action.startsWith("public."))
        return Response.json(await publicAction(tx, actor, b), { headers });
      if (b.action === "report" || b.action === "export") {
        const data = await report(tx, actor, b);
        if (b.action === "export") {
          await audit(tx, actor, "export", field(b.tab, 20), {
            page: b.page,
            period: b.period,
            rows: data.rows.length,
          });
          return Response.json(data, {
            headers: {
              ...headers,
              "Content-Disposition":
                'attachment; filename="academy-EGP-piastres.json"',
            },
          });
        }
        return Response.json(data, { headers });
      }
      return Response.json(await run(tx, actor, b), { headers });
    }));
  } catch (error) {
    return failure(error);
  }
}
