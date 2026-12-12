import { getClient } from "@/db";
import { getStudent } from "@/app/student-session";
import { requireApiAdmin } from "@/app/admin-auth";
import { filters, saleRows, csvCell } from "@/app/campus/reports";
import { failure } from "@/app/campus/http";
import { enforceAccountLimit } from "@/app/rate-limit";
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams,
    db = getClient();
  let owner: number | null = null;
  if (q.get("scope") === "admin") {
    const a = await requireApiAdmin();
    if (a instanceof Response) return a;
    const limited = enforceAccountLimit("campus-export", "admin:" + a.id, 20);
    if (limited) return limited;
  } else {
    const s = await getStudent();
    if (!s) return new Response(null, { status: 401 });
    const [p] =
      await db`select student_id from campus_profiles where student_id=${s.id} and status='active'`;
    if (!p) return new Response(null, { status: 403 });
    const limited = enforceAccountLimit("campus-export", "student:" + s.id, 20);
    if (limited) return limited;
    owner = s.id;
  }
  try {
    const f = filters(q);
    const ledger = q.get("type") === "ledger";
    const query = ledger
      ? db`select id,ambassador_id,event_key,kind,order_id,withdrawal_id,pending,available,reserved,withdrawn,created_at
      from campus_ledger where (${owner}::int is null or ambassador_id=${owner}) order by id`
      : saleRows(db, owner, f, null);
    const headers = ledger
      ? [
          "Entry",
          "Ambassador",
          "Event key",
          "Type",
          "Order",
          "Withdrawal",
          "Pending",
          "Available",
          "Reserved",
          "Withdrawn",
          "Date",
        ]
      : [
          "Order",
          "Course",
          "Promo code",
          "Semester",
          "Status",
          "Paid (piasters)",
          "Refunded (piasters)",
          "Rate (bps)",
          "Commission (piasters)",
          "Verified",
          "Net commission (piasters)",
        ];
    const columns = ledger
      ? [
          "id",
          "ambassador_id",
          "event_key",
          "kind",
          "order_id",
          "withdrawal_id",
          "pending",
          "available",
          "reserved",
          "withdrawn",
          "created_at",
        ]
      : [
          "id",
          "title",
          "promo_code",
          "semester",
          "status",
          "due",
          "refunded",
          "rate",
          "commission",
          "verified",
          "earned",
        ];
    const cursor = query.cursor(250)[Symbol.asyncIterator](),
      encode = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encode.encode("\ufeff" + headers.map(csvCell).join(",") + "\r\n"),
        );
      },
      async pull(controller) {
        const { value, done } = await cursor.next();
        if (done) {
          controller.close();
          return;
        }
        controller.enqueue(
          encode.encode(
            value
              .map((r) => columns.map((c) => csvCell(r[c])).join(","))
              .join("\r\n") + "\r\n",
          ),
        );
      },
      async cancel() {
        await cursor.return?.();
      },
    });
    return new Response(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="campus-' +
          (ledger ? "ledger" : "sales") +
          '.csv"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    return failure(e);
  }
}
