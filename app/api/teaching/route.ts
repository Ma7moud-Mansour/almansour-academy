import { getClient } from "@/db";
import { getAdmin } from "@/app/admin-auth";
import { getStudent } from "@/app/student-session";
import { readBody, failure } from "@/app/campus/http";
import { enforceAccountLimit, enforceRateLimit } from "@/app/rate-limit";
import { run, audit, type Actor } from "@/app/teaching/service";
import { report } from "@/app/teaching/reports";
import { field } from "@/app/campus/rules";
const headers = { "Cache-Control": "private, no-store" };
export async function POST(request: Request) {
  try {
    const b = await readBody(request);
    let actor: Actor;
    if (b.context === "admin") {
      const admin = await getAdmin();
      if (admin?.role !== "super_admin")
        return new Response(null, { status: 403 });
      actor = { admin: admin.id };
    } else {
      const s = await getStudent();
      if (!s) return new Response(null, { status: 401 });
      actor = { student: s.id };
    }
    const limit = enforceRateLimit(
      request,
      "teaching",
      JSON.stringify(actor),
      100,
      60000,
    );
    if (limit) return limit;
    if (b.action === "export") {
      const limited = enforceAccountLimit("teaching-export", JSON.stringify(actor), 20);
      if (limited) return limited;
    }
    return await getClient().begin(async (tx) => {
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
    });
  } catch (error) {
    return failure(error);
  }
}
