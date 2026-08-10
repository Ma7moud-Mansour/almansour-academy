import type { Metadata } from "next";
import "./control.css";

export const metadata: Metadata = {
  title: { default: "لوحة التحكم | المنصور", template: "%s | لوحة المنصور" },
  robots: { index: false, follow: false, nocache: true },
};

export default function ControlLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
