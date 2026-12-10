export default function BrandLogo({
  en = false,
  subtitle,
  compact = false,
}: {
  en?: boolean;
  subtitle?: string;
  compact?: boolean;
}) {
  const name = en ? "El Mansour" : "المنصور";
  const sub = subtitle ?? (en ? "Learning Academy" : "منصة تعليمية");
  return (
    <span className={`brand-identity${compact ? " compact" : ""}`}>
      <span className="brand-mark" aria-hidden="true">
        م
      </span>
      <span className="brand-text">
        <b>{name}</b>
        <small>{sub}</small>
      </span>
    </span>
  );
}
