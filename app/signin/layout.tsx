import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "تسجيل الدخول",
  alternates: { canonical: "/signin" },
  robots: { index: false, follow: true },
};

export default function SigninLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
