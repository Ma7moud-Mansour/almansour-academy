import test from "node:test";
import assert from "node:assert/strict";
import { enforceAccountLimit } from "../app/rate-limit.ts";
import { timed } from "../app/performance.ts";

test("incremental expiry keeps active account limits across sweeps", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 100000 });
  for (let n = 0; n < 2500; n++)
    assert.equal(enforceAccountLimit("perf", String(n), 1), null);
  t.mock.timers.tick(45000);
  assert.equal(enforceAccountLimit("perf", "protected", 1), null);
  t.mock.timers.tick(15001);
  for (let n = 2500; n < 5500; n++) enforceAccountLimit("perf", String(n), 1);
  assert.equal(enforceAccountLimit("perf", "protected", 1)?.status, 429);
  assert.equal(enforceAccountLimit("perf", "1", 1), null);
  t.mock.timers.tick(45000);
  assert.equal(enforceAccountLimit("perf", "protected", 1), null);
});

test("slow timing leaves results and failures intact and excludes sensitive inputs", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const clock = t.mock.method(performance, "now", () => 0);
  const sensitive = "private-example";
  assert.equal(await timed("catalog", async () => sensitive), sensitive);
  assert.equal(warn.mock.callCount(), 0);
  await assert.rejects(
    timed("teaching.report", async () => {
      clock.mock.mockImplementation(() => 900);
      throw Error(sensitive);
    }),
    /private-example/,
  );
  assert.equal(warn.mock.callCount(), 1);
  const output = JSON.stringify(warn.mock.calls[0].arguments);
  assert.doesNotMatch(output, /private-example/);
  assert.match(output, /teaching.report/);
});

import { createServer } from "node:http";
import { once } from "node:events";
import { groupBy } from "../app/group-by.ts";
import {
  template,
  observe,
  markRole,
  transaction,
} from "../app/performance.ts";

test("grouping retains stable order and duplicate keys without a new runtime built-in", () => {
  const rows = [
    { teacher: 2, id: 4 },
    { teacher: 1, id: 3 },
    { teacher: 2, id: 1 },
  ];
  assert.deepEqual(
    [...groupBy(rows, (r) => r.teacher)],
    [
      [2, [rows[0], rows[2]]],
      [1, [rows[1]]],
    ],
  );
  assert.equal(groupBy([], () => 0).size, 0);
});

test("only bounded templates reach telemetry", () => {
  assert.equal(
    template("/control/teaching/123?student=secret"),
    "/control/teaching/*",
  );
  assert.equal(template("/api/teaching?token=private"), "/api/teaching");
  assert.equal(template("/instructors/private"), "/instructors/*");
  assert.equal(template("/random-secret"), "other");
});

test("concurrent request IDs, roles and timings are isolated and sanitized", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const server = createServer(async (req, res) => {
    observe(req, res);
    const isAdmin = req.url?.startsWith("/control");
    markRole(isAdmin ? "admin" : "student");
    await transaction(async (ready) => {
      await new Promise((r) => setTimeout(r, isAdmin ? 18 : 1));
      ready();
      return 1;
    });
    res.writeHead(503);
    res.end("private-body");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === "object");
    const replies = await Promise.all(
      ["/control/teaching/secret", "/learn/secret"].map(async (path) => {
        const r = await fetch(
          "http://127.0.0.1:" + addr.port + path + "?token=private",
          {
            headers: { cookie: "id=secret", "X-Academy-Request-Id": "secret" },
          },
        );
        await r.text();
        return r.headers.get("x-academy-request-id");
      }),
    );
    assert.equal(new Set(replies).size, 2);
    const lines = warn.mock.calls.map((c) => String(c.arguments[0]));
    assert.doesNotMatch(lines.join(""), /private|secret/);
    const entries = lines.map((s) => JSON.parse(s));
    assert.equal(entries.length, 2);
    for (const [i, id] of replies.entries()) {
      const rec = entries.find((e) => e.id === id);
      assert.equal(rec.role, i ? "student" : "admin");
      assert.equal(rec.status, 503);
      assert.equal(rec.aborted, false);
      assert.ok(rec.dbMs >= rec.beginMs);
    }
  } finally {
    server.close();
  }
});
