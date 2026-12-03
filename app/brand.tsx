import Image from "next/image";
import Link from "next/link";

export default function Brand({ reversed = false }: { reversed?: boolean }) {
  return (
    <Link className={reversed ? "brand brand--reversed" : "brand"} href="/" aria-label="المنصور، الصفحة الرئيسية">
      <Image className="brand-logo" src="/almansour-logo.webp" alt="المنصور أكاديمية البرمجة" width={190} height={52} />
    </Link>
  );
}
