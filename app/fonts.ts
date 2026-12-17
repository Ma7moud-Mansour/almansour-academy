import localFont from "next/font/local";
// Preload Arabic and Latin Tajawal faces once for all routes to avoid late font swaps in both languages.
// Distinct family names preserve recruitment’s optional-display behavior.
export const academyArabic = localFont({
  variable: "--tajawal-ar",
  src: [
    {
      path: "../node_modules/@fontsource/tajawal/files/tajawal-arabic-400-normal.woff2",
      weight: "400",
    },
    {
      path: "../node_modules/@fontsource/tajawal/files/tajawal-arabic-500-normal.woff2",
      weight: "500",
    },
    {
      path: "../node_modules/@fontsource/tajawal/files/tajawal-arabic-700-normal.woff2",
      weight: "700",
    },
    {
      path: "../node_modules/@fontsource/tajawal/files/tajawal-arabic-800-normal.woff2",
      weight: "800",
    },
  ],
  display: "swap",
  adjustFontFallback: false,
});
export const academyLatin = localFont({
  variable: "--tajawal-latin",
  src: [
    {
      path: "../node_modules/@fontsource/tajawal/files/tajawal-latin-400-normal.woff2",
      weight: "400",
    },
    {
      path: "../node_modules/@fontsource/tajawal/files/tajawal-latin-500-normal.woff2",
      weight: "500",
    },
    {
      path: "../node_modules/@fontsource/tajawal/files/tajawal-latin-700-normal.woff2",
      weight: "700",
    },
    {
      path: "../node_modules/@fontsource/tajawal/files/tajawal-latin-800-normal.woff2",
      weight: "800",
    },
  ],
  display: "swap",
  adjustFontFallback: false,
});
