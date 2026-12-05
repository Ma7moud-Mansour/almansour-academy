import QRCode from "qrcode";
import { getClient } from "@/db";
import { getStudent } from "@/app/student-session";
import { absoluteUrl } from "@/app/seo";
export async function GET(request: Request) {
  const s = await getStudent();
  if (!s) return new Response(null, { status: 401 });
  const [p] =
    await getClient()`select code from campus_profiles where student_id=${s.id} and status='active'`;
  if (!p) return new Response(null, { status: 403 });
  const slug = new URL(request.url).searchParams.get("course");
  if (slug && slug.length > 220) return new Response(null, { status: 400 });
  const url = absoluteUrl(
    (slug ? "/courses/" + encodeURIComponent(slug) : "/") +
      "?ref=" +
      encodeURIComponent(p.code),
  );
  return new Response(
    new Uint8Array(await QRCode.toBuffer(url, { width: 360 })),
    {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, no-store",
      },
    },
  );
}
