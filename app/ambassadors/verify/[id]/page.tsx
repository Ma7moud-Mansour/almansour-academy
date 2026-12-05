import { notFound } from "next/navigation";
import Image from "next/image";
import QRCode from "qrcode";
import { getClient } from "@/db";
import { absoluteUrl } from "@/app/seo";
import { Frame, language, translate, type Query } from "@/app/campus/ui";
export const metadata = {
  title: "Campus ambassador certificate",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Query>;
}) {
  const { id } = await params,
    l = language(await searchParams),
    t = translate(l);
  if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id)) notFound();
  const [c] =
    await getClient()`select name,level,university,period,created_at,revoked from campus_certificates where id=${id}`;
  if (!c) notFound();
  const path = "/ambassadors/verify/" + id;
  return (
    <Frame l={l} path={path}>
      <section className="campus-panel">
        <span className="campus-eyebrow">
          {t("التحقق من الشهادة", "Certificate verification")}
        </span>
        <h1>
          {c.revoked
            ? t("شهادة ملغاة", "Revoked certificate")
            : t("شهادة سفير أكاديمية المنصور", "Campus Ambassador Certificate")}
        </h1>
        {!c.revoked && (
          <>
            <h2>{c.name}</h2>
            <p>
              {c.university} · {c.level}
            </p>
            <p>{c.period}</p>
            <p>
              {t("تاريخ الإصدار", "Issue date")} ·{" "}
              {c.created_at.toISOString().slice(0, 10)}
            </p>
            <Image
              unoptimized
              width={150}
              height={150}
              alt={t("رمز التحقق", "Verification QR")}
              src={await QRCode.toDataURL(absoluteUrl(path))}
            />
          </>
        )}
        <p dir="ltr">{id}</p>
      </section>
    </Frame>
  );
}
