"use client";
export default function DirectoryError({ reset }: { reset: () => void }) {
  return (
    <main className="container student-empty" role="alert">
      <h1>تعذّر تحميل بيانات المحاضرين</h1>
      <p lang="en">Unable to load instructor profiles.</p>
      <button className="primary" onClick={reset}>
        إعادة المحاولة · Retry
      </button>
    </main>
  );
}
