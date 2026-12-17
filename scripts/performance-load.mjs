import { setTimeout as sleep } from "node:timers/promises";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { freemem, cpus } from "node:os";
import assert from "node:assert/strict";

function ticks() {
  const data = cpus().map((c) => c.times);
  return [
    data.reduce((s, x) => s + x.idle, 0),
    data.reduce((s, x) => s + Object.values(x).reduce((n, v) => n + v, 0), 0),
  ];
}
const round = (v) => Math.round(v * 10) / 10;
const peak = (xs, key) => Math.max(0, ...xs.map((x) => x[key]));
function busy(start) {
  const end = ticks();
  return round(100 * (1 - (end[0] - start[0]) / (end[1] - start[1])));
}
export async function authSeries({
  routes,
  request,
  signIn,
  log,
  samples,
  events,
  derivations,
  restart,
}) {
  assert.ok(
    process.env.PERF_AUTH_BASE,
    "Provide an isolated copy of the previous local build",
  );
  let next = 60;
  for (let pass = 0; pass < 4; pass++) {
    for (const level of [1, 2, 4, 8, "mixed"]) {
      for (const version of pass % 2
        ? ["after", "before"]
        : ["before", "after"]) {
        await restart(
          version === "before" ? process.env.PERF_AUTH_BASE : undefined,
        );
        await request(routes.dashboard);
        await signIn(next++);
        await signIn(next++);
        await sleep(200);
        const cpu = samples.at(-1).cpu;
        samples.length = derivations.length = events.length = 0;
        const start = performance.now(),
          host = ticks(),
          elapsed = [],
          dash = [];
        const c = level === "mixed" ? 4 : level;
        for (let group = 0; group < Math.floor(12 / c); group++) {
          const [users, other] = await Promise.all([
            Promise.all(Array.from({ length: c }, () => signIn(next++))),
            level === "mixed"
              ? Promise.all(
                  Array.from({ length: 4 }, () => request(routes.dashboard)),
                )
              : [],
          ]);
          elapsed.push(...users.map((u) => round(u.ms)));
          dash.push(...other.map((u) => round(u.ms)));
        }
        const duration = round(performance.now() - start);
        await sleep(150);
        const auth = events.filter((e) => e.route === "/api/auth/signin");
        assert.equal(derivations.length, elapsed.length);
        log("auth-" + version + "-" + level + "-" + pass, {
          elapsed,
          dash,
          derive: derivations.map(round),
          duration,
          hostBusy: busy(host),
          cpuMs: Math.round((samples.at(-1).cpu - cpu) / 1000),
          rss: peak(samples, "rss"),
          lag: peak(samples, "lag"),
          dbMs: auth.map((e) => e.dbMs),
          beginMs: auth.map((e) => e.beginMs),
        });
      }
    }
  }
}

// Independent session tokens for local training data only. Use ordinary authorized
// HTTP reads, including the real signed second factor on the synthetic owner.
export async function ramp({
  db,
  routes,
  log,
  events,
  samples,
  runtime,
  pct,
  request,
}) {
  const sessions = Array.from({ length: 100 }, () => [
    randomUUID(),
    randomUUID(),
  ]);
  const hash = (v) => createHash("sha256").update(v).digest("base64url");
  await db`insert into student_sessions(student_id,token_hash,expires_at) select i,h,now()+interval '1 hour' from unnest(${db.array(sessions.map((s) => hash(s[0])))}::text[]) with ordinality t(h,i)`;
  await db`insert into admin_sessions(admin_id,token_hash,expires_at) select 1,h,now()+interval '1 hour' from unnest(${db.array(sessions.map((s) => hash(s[1])))}::text[]) t(h)`;
  const clients = sessions.map(([s, a]) => ({
    student: "student_session=" + s,
    admin:
      "admin_session=" +
      a +
      "; admin_factor=" +
      createHmac("sha256", Buffer.alloc(20))
        .update("admin-session:" + a)
        .digest("hex"),
  }));
  const paths = {
    public: ["home", "catalog", "person", "course", "directory"],
    student: ["dashboard", "learning", "dashboard"],
    teacher: ["instructor", "teacherSales"],
    reports: ["overview", "people", "promos", "sales"],
    mixed: [
      "catalog",
      "dashboard",
      "overview",
      "person",
      "instructor",
      "promos",
      "learning",
      "admin",
      "directory",
      "content",
    ],
  };
  routes.teacherSales = ["/instructor?tab=sales", routes.dashboard[1]];
  for (const k of new Set(Object.values(paths).flat()))
    await request(routes[k]);
  async function test(kind, c, n, think, label = kind) {
    const keys = paths[kind],
      elapsed = [];
    let requests = 0,
      errors = 0,
      connections = 0,
      active = 0,
      checking = false,
      unsafe = false;
    const monitor = setInterval(async () => {
      if (checking) return;
      checking = true;
      try {
        const [counts] =
          await db`select count(*)::int connections,count(*) filter(where state='active')::int active from pg_stat_activity where datname=current_database() and pid<>pg_backend_pid()`;
        active = Math.max(active, counts.active);
        connections = Math.max(connections, counts.connections);
        if (
          connections >= 50 ||
          freemem() < 2 * 1024 ** 3 ||
          samples.at(-1)?.rss > 560
        )
          unsafe = true;
      } catch {
        unsafe = true;
      } finally {
        checking = false;
      }
    }, 150);
    await sleep(200);
    const cpu = samples.at(-1).cpu;
    samples.length = runtime.length = events.length = 0;
    const start = performance.now(),
      host = ticks();
    try {
      await Promise.all(
        Array.from({ length: c }, async (_, client) => {
          while (requests < n && !unsafe) {
            const k = keys[requests++ % keys.length];
            const [path, cookie] = routes[k];
            const scoped =
              k === "instructor" || k === "teacherSales" ? client % 40 : client;
            const key = cookie === routes.admin[1] ? "admin" : "student";
            try {
              elapsed.push(
                (await request([path, cookie ? clients[scoped][key] : null]))
                  .ms,
              );
            } catch {
              errors++;
              if (errors >= 3) unsafe = true;
            }
            if (think) await sleep(think);
          }
        }),
      );
    } finally {
      clearInterval(monitor);
    }
    const ms = performance.now() - start;
    await sleep(150);
    const waits = events.map((e) => e.beginMs).filter(Number.isFinite);
    const d = {
      n: elapsed.length,
      errors,
      seconds: round(ms / 1000),
      think,
      rps: round((elapsed.length * 1000) / ms),
      p50: pct(elapsed),
      p95: pct(elapsed, 0.95),
      p99: pct(elapsed, 0.99),
      rss: peak(samples, "rss"),
      cpuMs: Math.round((samples.at(-1).cpu - cpu) / 1000),
      hostBusy: busy(host),
      lag: peak(samples, "lag"),
      eluMax: peak(runtime, "elu"),
      connections,
      active,
      beginN: waits.length,
      beginP95: waits.length ? pct(waits, 0.95) : null,
    };
    log("load-" + label + "-" + c, d);
    return (
      !unsafe &&
      !errors &&
      d.p95 < 1000 &&
      d.lag < 500 &&
      d.rss < 550 &&
      d.hostBusy < 85
    );
  }
  if (process.argv.includes("--steady")) {
    // Repeat below the knee. Do not progress beyond the same safety bounds.
    for (let i = 1; i <= 4; i++) {
      if (!(await test("mixed", 6, 1000, 120, "steady" + i))) break;
    }
    return;
  }
  for (const kind of ["public", "student", "teacher", "reports"]) {
    if (!(await test(kind, 4, 240, 45))) return;
  }
  for (const c of [1, 2, 4, 6, 8, 10, 15, 25, 50, 100]) {
    if (!(await test("mixed", c, 400, 90))) break;
  }
}
