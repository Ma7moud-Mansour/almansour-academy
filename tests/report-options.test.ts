import { test } from "node:test";
import assert from "node:assert/strict";
import { reportOptions, reportPage } from "../app/teaching/report-options.ts";
test("report filters cannot leak to unrelated tabs or personal reports", () => {
  const sales = {
    teacher: 1,
    course: "2",
    period: "2026-11",
    lang: "en",
    search: " Test ",
    publication: "live",
  };
  assert.deepEqual(reportOptions("fees", true, sales), { lang: "en" });
  assert.deepEqual(reportOptions("wallet", true, sales), {
    lang: "en",
    teacher: "1",
    period: "2026-11",
  });
  assert.deepEqual(reportOptions("people", true, sales), {
    lang: "en",
    teacher: "1",
    period: "2026-11",
    search: "Test",
    publication: "live",
  });
  assert.deepEqual(reportOptions("sales", false, sales), {
    course: "2",
    period: "2026-11",
    lang: "en",
    search: "Test",
  });
});
test("paginate in 25-row pages without phantom next links", () => {
  for (const n of [0, 1, 24, 25, 26, 50, 51]) {
    const all = Array.from({ length: n }, (_, i) => i);
    const out: number[] = [];
    do {
      const result = reportPage(all.slice(out.length, out.length + 26));
      out.push(...result.rows);
      assert.equal(result.hasNext, out.length < n);
      if (!result.hasNext) break;
    } while (out.length <= n);
    assert.deepEqual(out, all);
  }
});
