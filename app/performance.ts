import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

// Keep the vocabulary fixed. No request values or exceptions are serialized.
type Operation =
  | "catalog"
  | "teaching.report"
  | "teaching.api"
  | "teaching.close"
  | "teaching.preview"
  | "student.dashboard"
  | "db.health"
  | "db.account"
  | "db.transaction"
  | "auth.derive"
  | "mail.delivery";
type Role = "student" | "instructor" | "admin" | "unknown";
type Trace = {
  id: string;
  route: string;
  method: string;
  role: Role;
  dbMs?: number;
  beginMs?: number;
  externalMs?: number;
  authMs?: number;
};
type Monitor = {
  context: AsyncLocalStorage<Trace>;
  registered?: boolean;
  minute: number;
  count: number;
  dropped: number;
  lagMs?: number;
};
const shared = globalThis as typeof globalThis & { academyTelemetry?: Monitor };
const state: Monitor = (shared.academyTelemetry ??= {
  context: new AsyncLocalStorage<Trace>(),
  minute: 0,
  count: 0,
  dropped: 0,
});
export const monitoring = process.env.ACADEMY_MONITOR === "1";
function setting(
  input: string | undefined,
  fallback: number,
  min: number,
  max: number,
) {
  const n = Number(input);
  return input?.trim() && Number.isFinite(n)
    ? Math.max(min, Math.min(n, max))
    : fallback;
}
const sample = setting(process.env.ACADEMY_SAMPLE, 0.01, 0, 1);
const slow = setting(process.env.ACADEMY_SLOW_MS, 750, 50, 60000);
const limit = setting(process.env.ACADEMY_LOG_PER_MIN, 120, 5, 2000);
export function counters() {
  const { rss, heapUsed, external } = process.memoryUsage();
  return {
    rssMiB: Math.round(rss / 1048576),
    heapMiB: Math.round(heapUsed / 1048576),
    externalMiB: Math.round(external / 1048576),
    loopWindowMaxMs: state.lagMs,
  };
}
function emit(event: string, fields: Record<string, unknown>, warning = false) {
  const minute = Math.floor(Date.now() / 60000);
  if (minute !== state.minute) {
    state.minute = minute;
    state.count = 0;
  }
  if (event !== "runtime" && ++state.count > limit) {
    state.dropped++;
    return;
  }
  const line = JSON.stringify({
    event,
    utc: new Date().toISOString(),
    pid: process.pid,
    ...fields,
  });
  if (warning) console.warn(line);
  else console.info(line);
}
export function heartbeat(lagMs: number, elu: number, p95: number) {
  state.lagMs = lagMs;
  emit("runtime", {
    ...counters(),
    loopP95Ms: p95,
    elu,
    uptime: Math.round(process.uptime()),
    dropped: state.dropped,
  });
  state.dropped = 0;
}
const paths = new Set([
  "/",
  "/courses",
  "/instructors",
  "/control",
  "/control/teaching",
  "/instructor",
  "/dashboard",
  "/signin",
  "/signup",
  "/api/teaching",
  "/api/health",
  "/api/auth/signin",
  "/api/auth/signup",
  "/api/content",
  "/api/admin/students",
  "/api/admin/courses",
]);
export function template(url: string) {
  const path = url.split("?", 1)[0];
  if (paths.has(path)) return path;
  for (const base of [
    "/courses",
    "/instructors",
    "/learn",
    "/control/teaching",
    "/control",
    "/api/admin",
    "/api",
    "/_next",
  ])
    if (path.startsWith(base + "/")) return base + "/*";
  return "other";
}
export function observe(request: IncomingMessage, response: ServerResponse) {
  const start = performance.now();
  const route = template(request.url ?? "");
  if (route === "/_next/*" || response.headersSent) return;
  const method = request.method ?? "";
  const info: Trace = {
    id: randomUUID(),
    method: /^(GET|POST|PATCH|PUT|DELETE|HEAD|OPTIONS)$/.test(method)
      ? method
      : "other",
    route,
    role: "unknown",
  };
  response.setHeader("X-Academy-Request-Id", info.id);
  state.context.enterWith(info);
  response.once("close", () => {
    const ms = Math.round(performance.now() - start);
    const status = response.statusCode;
    const aborted = !response.writableFinished;
    const warn = aborted || status >= 500 || ms >= slow;
    if (warn || Math.random() < sample)
      emit("http", { ...info, status, ms, aborted, ...counters() }, warn);
  });
}
export function markRole(role: Role) {
  const info = state.context.getStore();
  if (info) info.role = role;
}
export function monitorState() {
  return state;
}
export async function timed<T>(
  operation: Operation,
  work: () => Promise<T>,
): Promise<T> {
  const start = performance.now();
  let ok = false,
    timeout = false;
  try {
    const result = await work();
    ok = true;
    return result;
  } catch (error) {
    timeout = error instanceof Error && error.name === "TimeoutError";
    throw error;
  } finally {
    const ms = Math.round(performance.now() - start);
    const info = state.context.getStore();
    if (info) {
      if (
        operation.startsWith("db.") ||
        operation === "catalog" ||
        operation === "student.dashboard"
      )
        info.dbMs = (info.dbMs ?? 0) + ms;
      if (operation === "mail.delivery")
        info.externalMs = (info.externalMs ?? 0) + ms;
      if (operation === "auth.derive") info.authMs = ms;
    }
    if (ms >= slow || (monitoring && !ok))
      emit(
        "operation",
        { operation, id: info?.id, ms, ok, timeout, ...counters() },
        true,
      );
  }
}
// Includes pool queue, connection establishment and BEGIN round trip.
export function transaction<T>(work: (acquired: () => void) => Promise<T>) {
  const start = performance.now();
  const info = state.context.getStore();
  return timed("db.transaction", () =>
    work(() => {
      if (info)
        info.beginMs =
          (info.beginMs ?? 0) + Math.round(performance.now() - start);
    }),
  );
}
