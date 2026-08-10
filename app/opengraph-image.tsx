import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt = "منصة المنصور لكورسات البرمجة والذكاء الاصطناعي لطلاب الجامعات";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const runtime = "nodejs";

const tajawalBold = readFile(
  join(process.cwd(), "node_modules/@fontsource/tajawal/files/tajawal-arabic-700-normal.woff"),
);

export default async function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        alignItems: "center",
        background: "linear-gradient(135deg, #041936 0%, #092d62 100%)",
        color: "white",
        direction: "rtl",
        display: "flex",
        flexDirection: "column",
        fontFamily: "Tajawal",
        height: "100%",
        justifyContent: "center",
        padding: "70px",
        textAlign: "center",
        width: "100%",
      }}
    >
      <div style={{ color: "#f39200", display: "flex", fontSize: 32, marginBottom: 28 }}>
        البرمجة أكاديمية
      </div>
      <div style={{ display: "flex", fontSize: 82, fontWeight: 800, marginBottom: 24 }}>
        المنصور منصة
      </div>
      <div style={{ display: "flex", fontSize: 42, lineHeight: 1.5 }}>
        تفكير طريقة البرمجة، مادة مش البرمجة
      </div>
      <div
        style={{
          background: "#f39200",
          borderRadius: 999,
          display: "flex",
          fontSize: 28,
          marginTop: 48,
          padding: "14px 34px",
        }}
      >
        وتقدم، اختبارات، واجبات، عملية كورسات
      </div>
    </div>,
    {
      ...size,
      fonts: [{ name: "Tajawal", data: await tajawalBold, weight: 700, style: "normal" }],
    },
  );
}
