import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "منصة المنصور لتعليم البرمجة",
    short_name: "المنصور",
    description: "كورسات عملية لطلاب الجامعات مع واجبات واختبارات ومتابعة للتقدم.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#061d43",
    lang: "ar",
    dir: "rtl",
    icons: [
      {
        src: "/favicon.svg?v=2",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
