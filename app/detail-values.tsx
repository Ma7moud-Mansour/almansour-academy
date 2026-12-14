export function DetailValues({
  value,
  en = false,
}: {
  value: unknown;
  en?: boolean;
}) {
  if (typeof value === "boolean")
    return value ? (en ? "Yes" : "نعم") : en ? "No" : "لا";
  if (!value || typeof value !== "object")
    return <bdi>{String(value ?? "—")}</bdi>;
  const labels: Record<string, string> = {
    before: "سابقًا",
    after: "بعد التعديل",
    status: "الحالة",
    name: "الاسم",
    title: "العنوان",
    reason: "السبب",
    id: "الرقم",
    courseId: "رقم الكورس",
    studentId: "رقم الطالب",
    published: "النسخة المنشورة",
    visible: "ظاهر",
    featured: "مميز",
    slug: "الرابط",
    priority: "الأولوية",
    teacher: "المحاضر",
    version: "النسخة",
  };
  return (
    <dl style={{ overflowWrap: "anywhere" }}>
      {Object.entries(value).map(([key, v]) => (
        <div key={key}>
          <dt>{(!en && labels[key]) || key.replaceAll("_", " ")}</dt>
          <dd>
            <DetailValues value={v} en={en} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
