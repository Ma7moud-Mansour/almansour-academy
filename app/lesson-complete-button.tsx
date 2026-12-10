"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function LessonCompleteButton({
  lessonId,
  initialCompleted,
  nextLessonHref,
  nextLessonTitle,
}: {
  lessonId: number;
  initialCompleted: boolean;
  nextLessonHref?: string | null;
  nextLessonTitle?: string | null;
}) {
  const router = useRouter();
  const [completed, setCompleted] = useState(initialCompleted);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function toggle() {
    setBusy(true);
    setMessage("");
    const nextState = !completed;
    try {
      const response = await fetch("/api/student/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonId, completed: nextState }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setMessage(data.error || "تعذر تحديث التقدم");
        setBusy(false);
        return;
      }
      setCompleted(nextState);
      setMessage(
        nextState ? "تم تسجيل المحاضرة كمكتملة ✓" : "تم إلغاء علامة الإكمال",
      );
      router.refresh();
    } catch {
      setMessage("حدث خطأ في الاتصال، حاول مرة تانية");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="lesson-completion">
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        className={completed ? "completed" : ""}
      >
        {busy
          ? "جاري الحفظ..."
          : completed
            ? "✓ المحاضرة مكتملة"
            : "تحديد كمكتملة"}
      </button>
      {completed && nextLessonHref && (
        <Link className="lesson-nav-btn next-lesson" href={nextLessonHref}>
          التالي: {nextLessonTitle} ←
        </Link>
      )}
      {message && <small role="status">{message}</small>}
    </div>
  );
}
