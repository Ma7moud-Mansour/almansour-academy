import test from "node:test";
import assert from "node:assert/strict";
import { enforceAccountLimit, enforceRateLimit } from "../app/rate-limit.ts";
test("authenticated limits isolate accounts, role namespaces and actions", () => {
  assert.equal(enforceAccountLimit("export", "student:1", 1), null);
  const denied = enforceAccountLimit("export", "student:1", 1);
  assert.equal(denied?.status, 429);
  assert.ok(Number(denied?.headers.get("Retry-After")) > 0);
  assert.equal(enforceAccountLimit("export", "student:2", 1), null);
  assert.equal(enforceAccountLimit("export", "admin:1", 1), null);
  assert.equal(enforceAccountLimit("write", "student:1", 1), null);
});
test("rate limiter blocks requests after the configured limit", async () => {
  const request = new Request("https://example.test", {
    headers: { "x-forwarded-for": "192.0.2.1" },
  });
  assert.equal(
    enforceRateLimit(request, "test", "student@example.com", 2, 60_000),
    null,
  );
  assert.equal(
    enforceRateLimit(request, "test", "student@example.com", 2, 60_000),
    null,
  );
  const blocked = enforceRateLimit(
    request,
    "test",
    "student@example.com",
    2,
    60_000,
  );
  assert.equal(blocked?.status, 429);
  assert.ok(Number(blocked?.headers.get("Retry-After")) >= 1);
});
