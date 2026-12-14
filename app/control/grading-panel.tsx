"use client";
import { useState } from "react";
import { useAdminItems } from "./use-admin-items";
type Item = {
  kind: "assignment" | "quiz";
  attemptId: number;
  studentName: string;
  assessmentTitle: string;
  answerId: number;
  question: string;
  textAnswer: string | null;
  points: number;
};
// Assignment and quiz answers have independent ID sequences.
function answerKey(item: Item) {
  return `${item.kind}-${item.answerId}`;
}

export default function GradingPanel() {
  const { items, ready, loading, error, load } =
    useAdminItems<Item>("/api/admin/grading");
  const [scores, setScores] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);

  async function grade(item: Item) {
    const key = answerKey(item);
    if (savingId !== null || !ready || !scores[key]) return;
    setSavingId(key);
    setMessage("");
    try {
      const response = await fetch("/api/admin/grading", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: item.kind,
          answerId: item.answerId,
          awardedPoints: scores[key],
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setMessage(data.error || "تعذر الحفظ");
        return;
      }
      setMessage("تم حفظ الدرجة");
      await load();
    } catch {
      setMessage("تعذر حفظ الدرجة. راجع القائمة قبل تكرار المحاولة.");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <section className="admin-section" id="grading" aria-busy={loading}>
      {loading && (
        <p role="status">
          {items.length ? "جارٍ تحديث القائمة…" : "جارٍ التحميل…"}
        </p>
      )}
      {error && (
        <p role="alert">
          {error} {items.length > 0 && "تظهر آخر نتيجة متاحة."}{" "}
          <button type="button" onClick={load}>
            إعادة المحاولة
          </button>
        </p>
      )}
      {message && <div className="admin-message">{message}</div>}
      <div className="admin-section-head">
        <div>
          {ready && <small>{items.length} إجابة</small>}
          <h2>التصحيح اليدوي</h2>
        </div>
      </div>
      <div className="grading-list">
        {items.map((item) => (
          <article key={answerKey(item)}>
            <header>
              <b>{item.studentName}</b>
              <span>
                {item.assessmentTitle} ·{" "}
                {item.kind === "quiz" ? "كويز" : "واجب"}
              </span>
            </header>
            <h3>{item.question}</h3>
            <p>{item.textAnswer || "لم يكتب الطالب إجابة"}</p>
            <div>
              <label>
                الدرجة من {item.points}
                <input
                  type="number"
                  min="0"
                  max={item.points}
                  step=".25"
                  value={scores[answerKey(item)] ?? ""}
                  onChange={(event) =>
                    setScores((current) => ({
                      ...current,
                      [answerKey(item)]: event.target.value,
                    }))
                  }
                />
              </label>
              <button
                type="button"
                disabled={
                  !ready || savingId !== null || !scores[answerKey(item)]
                }
                onClick={() => grade(item)}
              >
                {savingId === answerKey(item) ? "جارٍ الحفظ…" : "حفظ الدرجة"}
              </button>
            </div>
          </article>
        ))}
        {ready && !items.length && (
          <p className="empty-admin-row">لا توجد إجابات في انتظار التصحيح.</p>
        )}
      </div>
    </section>
  );
}
