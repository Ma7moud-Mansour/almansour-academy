import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "إنشاء حساب طالب",
  alternates: { canonical: "/signup" },
  robots: { index: false, follow: true },
};

export default function SignupLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
