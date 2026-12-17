// Opt-in, loopback-only benchmark. All fixtures are generated inside a fresh database.
import { createInterface } from "node:readline";
import assert from "node:assert/strict";
import { randomUUID, createHash, createHmac } from "node:crypto";
import { spawn } from "node:child_process";
import net from "node:net";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { chromium } from "playwright-core";
import { runtimeProbe, endurance } from "./performance-runtime.mjs";
import { hashPassword } from "../app/student-auth.ts";
import { accounting } from "../app/teaching/finance.ts";
import { report } from "../app/teaching/reports.ts";
if (!process.env.CAMPUS_TEST_DATABASE_URL)
  throw Error(
    "Set CAMPUS_TEST_DATABASE_URL to a disposable local PostgreSQL instance",
  );
const url = new URL(process.env.CAMPUS_TEST_DATABASE_URL);
assert.equal(url.hostname, "127.0.0.1");
assert.equal(url.search, "");
const root = postgres(url.href, { max: 1 }),
  name = "perf_" + randomUUID().replaceAll("-", "");
const hash = (s) => createHash("sha256").update(s).digest("base64url");
const ownerToken = randomUUID(),
  studentToken = randomUUID(),
  password = randomUUID();
const admin =
  "admin_session=" +
  ownerToken +
  "; admin_factor=" +
  createHmac("sha256", Buffer.alloc(20))
    .update("admin-session:" + ownerToken)
    .digest("hex");
const student = "student_session=" + studentToken;
const results = {},
  log = (key, value) => {
    results[key] = value;
    console.log(key, JSON.stringify(value));
  };
await root`create database ${root(name)}`;
url.pathname = "/" + name;
let trace = null;
const db = postgres(url.href, {
  max: 1,
  onnotice: () => {},
  prepare: false,
  connection: { TimeZone: "Africa/Cairo" },
  debug: (_, sql, params) => {
    if (trace && /^(select|with)/i.test(sql.trim()))
      trace.push([sql, [...params]]);
  },
});
let server, browser;
try {
  // The migration driver installs Drizzle codecs. Keep the ledger driver independent.
  const migrationClient = postgres(url.href, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(migrationClient), { migrationsFolder: "drizzle-pg" });
  } finally {
    await migrationClient.end();
  }
  const pw = await hashPassword(password);
  await db`insert into admins(full_name,email,role,password_hash,password_salt) values('Owner','owner@example.test','super_admin','x','x')`;
  await db`insert into admin_sessions(admin_id,token_hash,expires_at) values(1,${hash(ownerToken)},now()+interval '1 hour')`;
  await db`insert into students(full_name,email,phone,study_year,faculty,university,password_hash,password_salt,email_verified_at)
 select 'Person '||n,'p'||n||'@example.test','010'||lpad(n::text,8,'0'),1,'Faculty','University',${pw.hash},${pw.salt},now() from generate_series(1,6000)n`;
  await db`insert into student_sessions(student_id,token_hash,expires_at) values(1,${hash(studentToken)},now()+interval '1 hour')`;
  const small = process.argv.includes("--small");
  const fixture = `
insert into teaching_profiles(name,email,student,status,accepted) select full_name,email,id,'active',now() from students where id<=40 order by id;
insert into teaching_terms(teacher,rate,shared,referral,budget,notice,creator) select id,1500,true,'shared',0,'synthetic',1 from teaching_profiles order by id;
insert into teaching_bios(teacher,content,completion,status,submitted,reviewed,reviewer) select id,jsonb_build_object('name',name,'headline','Professor','field','Science','intro','Intro','skills','SQL'),50,'approved',now(),now(),1 from teaching_profiles;
insert into teaching_slugs select 'person-'||id,id from teaching_profiles;
insert into teaching_public(teacher,slug,published,visible,featured,show_students) select teacher,'person-'||teacher,id,true,teacher<=3,true from teaching_bios;
insert into courses(title,slug,description,published,status) select 'Course '||n,'test-'||n,repeat('Material ',16),true,'published' from generate_series(1,120)n;
insert into course_modules(course_id,title,published,sort_order) select id,'Module '||n,true,n from courses cross join generate_series(1,8)n;
insert into lessons(module_id,title,slug,description,published,sort_order,duration_minutes) select id,'Lesson '||n,'m'||id||'-'||n,repeat('Lesson ',24),true,n,12 from course_modules cross join generate_series(1,15)n;
insert into teaching_courses(course,teacher,version,selling) select id,1+(id-1)%40,1,true from courses;
insert into enrollments(student_id,course_id,status) select id,n,'active' from students cross join generate_series(1,12)n where id<=1000;
insert into teaching_requests(course,kind,version,proposal,previous,status,reason,created) select id,'promo',1,'{}','{}','approved','fixture','2025-01-01'::date+id from courses;
insert into teaching_promos(code,request,course,fixed,minimum,personal,discount,starts,ends,cap,funding) select 'EM'||lpad(course::text,4,'0'),id,course,true,0,1,100,'2025-01-01'::date+course,'2027-01-01',500,'shared' from teaching_requests;
insert into campus_orders(student_id,course_id,base,discount,due,status,expires,verified,reference,refunded,promo_code) select 1+(n-1)%6000,1+(n-1)%120,10000,100,9900,'verified',now(), '2026-01-01'::date+((n-1)/1000)*interval '1 month','S'||n,case when n%13=0 then 200 else 0 end,'EM'||lpad(((n-1)%120+1)::text,4,'0') from generate_series(1,12000)n;
insert into teaching_sales(receipt,course,terms,version,gross,promo,funding,referral) select id,course_id,1+(course_id-1)%40,1,10000,promo_code,'shared','shared' from campus_orders;
insert into teaching_fees(receipt,amount,reference,creator) select receipt,100,'fee'||receipt,1 from teaching_sales where receipt<=11500;
insert into teaching_closings(period,digest,creator,overhead) select distinct period,period,1,0 from teaching_report where receipt<=10000;
insert into teaching_lines(period,receipt,teacher,cash,fees,ambassador,expenses,commission,subsidy,referral_shift,earnings,loss,allocations) select period,receipt,teacher,net,100,0,0,(net-100)*15/100,0,0,(net-100)*85/100,0,'{}' from teaching_report where receipt<=10000;
`;
  const assets = process.argv.includes("--assets");
  const seed = assets
    ? fixture.replace(
        "insert into teaching_courses",
        "update courses set thumbnail_url='/almansour-logo.webp?sample='||id; insert into teaching_courses",
      )
    : fixture;
  await db.unsafe(
    small
      ? fixture
          .replace("1,120)n", "1,6)n")
          .replace("1,12000)n", "1,60)n")
          .replace("1,12)n", "1,3)n")
          .replace("1,8)n", "1,2)n")
          .replaceAll("%120", "%6")
      : seed,
  );
  const closing = process.argv.includes("--closing");
  assert.ok(!(closing && small), "Use --closing on the full fixture");
  if (closing) {
    await db`insert into campus_profiles(student_id,code,university) values(6000,'PERFORMANCE','University')`;
    const start = performance.now();
    await db`insert into campus_refunds(order_id,reference,amount,created_at) select id,'test-ref-'||id,refunded,verified from campus_orders where refunded>0`;
    const middle = performance.now();
    await db`insert into campus_ledger(ambassador_id,event_key,kind,order_id,pending,available) select 6000,'commission:'||id,'commission',id,0,0 from campus_orders where id%3=0`;
    log("fixtureWrites", {
      refundMs: middle - start,
      ledgerMs: performance.now() - middle,
    });
  }
  await db`analyze`;
  if (closing) {
    trace = null;
    log(
      "indexSizes",
      await db`select indexrelname,pg_relation_size(indexrelid)::int bytes from pg_stat_user_indexes where indexrelname in ('campus_refund_order','campus_ledger_order') order by 1`,
    );
    const period = "2026-11";
    for (const action of ["preview", "close"]) {
      const start = performance.now();
      trace = [];
      const data = await db.begin((tx) =>
        accounting(tx, 1, {
          action,
          period,
          digest: results.preview?.digest,
          reconciled: "yes",
        }),
      );
      log(action, {
        ms: Math.round(performance.now() - start),
        digest: data.digest,
        lines: data.lines?.length,
      });
      const statements = trace;
      trace = null;
      if (action === "preview") assert.equal(data.lines.length, 1000);
      if (action === "preview")
        for (const [i, [sql, args]] of statements.entries())
          if (/campus_refunds/.test(sql))
            log("closePlan" + i, await plansForClose(sql, args));
    }
    log(
      "lines",
      await db`select count(*) n,md5(string_agg(to_jsonb(l)::text,',' order by receipt)) digest from teaching_lines l where period=${period}`,
    );
    assert.equal(results.lines[0].n, "1000");
    assert.equal(results.lines[0].digest, "48595756c5c42f4f8656713047d12f71");
  }
  async function plansForClose(sql, args) {
    const [row] = await db.unsafe(
      "explain (analyze,buffers,format json) " + sql,
      args,
    );
    const plan = row["QUERY PLAN"][0],
      nodes = [];
    function visit(p) {
      if (["campus_ledger", "campus_refunds"].includes(p["Relation Name"]))
        nodes.push([
          p["Node Type"],
          p["Relation Name"],
          p["Actual Loops"],
          p["Rows Removed by Filter"],
        ]);
      for (const c of p.Plans || []) visit(c);
    }
    visit(plan.Plan);
    return {
      ms: plan["Execution Time"],
      hits: plan.Plan["Shared Hit Blocks"],
      nodes,
    };
  }
  log(
    "pg",
    await db`select current_setting('server_version') version,current_setting('max_connections') connections`,
  );
  const plans = async (query, args = []) => {
    const [row] = await db.unsafe(
      "explain (analyze,buffers,format json) " + query,
      args,
    );
    const plan = row["QUERY PLAN"][0],
      nodes = [];
    function visit(p) {
      if (p["Actual Loops"] > 100 || p["Actual Rows"] > 5000)
        nodes.push([
          p["Relation Name"] || p["Node Type"],
          p["Actual Loops"],
          p["Actual Rows"],
        ]);
      for (const c of p.Plans || []) visit(c);
    }
    visit(plan.Plan);
    return {
      ms: plan["Execution Time"],
      hits: plan.Plan["Shared Hit Blocks"],
      loops: nodes.slice(0, 10),
    };
  };
  trace = null;
  log(
    "feePlan",
    await plans("select count(*) from teaching_report where fees is null"),
  );
  log(
    "antiPlan",
    await plans(
      "select count(*) from teaching_sales s join campus_orders o on o.id=s.receipt where o.verified is not null and not exists(select from teaching_fees f where f.receipt=s.receipt)",
    ),
  );
  for (const [key, options, actor] of [
    ["overview", {}],
    ["month", { period: "2026-12" }],
    ["course", { course: 1 }],
    ["instructor", {}, { student: 1 }],
    ["empty", { period: "2024-01" }],
    ["sales", { tab: "sales" }],
    ["promos", { tab: "promos" }],
    ["wallet", { tab: "wallet" }],
    ["teacherPromo", { tab: "promos" }, { student: 1 }],
    ["promoMonth", { tab: "promos", period: "2026-11", page: 3 }],
    ["filtered", { teacher: 1, period: "2026-01" }],
    ["attribution", { tab: "attribution" }],
    ["requests", { tab: "requests" }],
  ]) {
    trace = [];
    const start = performance.now();
    const out = await db.begin((tx) =>
      report(tx, actor ?? { admin: 1 }, options),
    );
    const queries = trace;
    trace = null;
    assert.ok(
      queries.length <= (options.tab ? 2 : 8),
      "report query count: " + key,
    );
    log("sql-" + key, {
      ms: Math.round(performance.now() - start),
      statements: queries.length,
      hash: hash(JSON.stringify(out)),
      rows: out.rows.length,
    });
    if (["overview", "promos"].includes(key))
      for (const [i, [sql, args]] of queries.entries())
        if (/teaching_report|teaching_sales|teaching_promos/.test(sql))
          log(key + i, await plans(sql, args));
  }
  if (!process.argv.includes("--sql-only")) await run();
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    const exit = once(server, "exit");
    server.kill();
    await exit;
  }
  await db.end();
  await root`drop database ${root(name)} with (force)`;
  await root.end();
}
async function run() {
  const probe = net.createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port,
    origin = "http://127.0.0.1:" + port;
  await new Promise((r) => probe.close(r));
  const burst = process.argv.includes("--signup-burst");
  const observe = [
    "--signup-burst",
    "--ramp",
    "--observe",
    "--auth-series",
  ].some((k) => process.argv.includes(k));
  const events = [];
  const loginOnly =
    process.argv.includes("--login-only") ||
    process.argv.includes("--auth-series");
  // Trace only async work duration in the isolated Node child, never inputs.
  const passwordProbe = `import {createHook} from "node:async_hooks";
const starts = new Map()
createHook({
  init(id,type){if(type==="PBKDF2REQUEST")starts.set(id,performance.now())},
  before(id){
    if(!starts.has(id))return
    const deriveMs=performance.now()-starts.get(id)
    starts.delete(id)
    process.send?.({deriveMs})
  }
}).enable()`;
  const measureDerivation = loginOnly && !process.argv.includes("--no-probe");
  const runtime = [];
  const sample = `${process.argv.includes("--endurance") || process.argv.includes("--ramp") ? runtimeProbe : ""}
${measureDerivation ? passwordProbe : ""}
${
  burst
    ? `const nativeFetch=globalThis.fetch;
globalThis.fetch=async (input,init)=>{
 const target=new URL(typeof input==="string"?input:input.url||input.href);
 if(target.origin==="https://api.resend.com"){
   process.send?.({mockMail:true});
   return Response.json({id:"synthetic"});
 }
 if(target.hostname!=="127.0.0.1")throw Error("external request refused during isolated signup");
 return nativeFetch(input,init)
}`
    : ""
}
import {monitorEventLoopDelay} from 'node:perf_hooks';
const h=monitorEventLoopDelay({resolution:10});h.enable()
setInterval(()=>{const {user,system}=process.cpuUsage();process.send?.({cpu:user+system,rss:Math.round(process.memoryUsage().rss/1048576),lag:Math.round(h.max/1e6)});h.reset()},100).unref()`;
  let mockMail = 0;
  function startServer(directory) {
    server = spawn(
      process.execPath,
      [
        "--import",
        "data:text/javascript," + encodeURIComponent(sample),
        "node_modules/next/dist/bin/next",
        "start",
        ...(directory ? [directory] : []),
        "-H",
        "127.0.0.1",
        "-p",
        String(port),
      ],
      {
        windowsHide: true,
        stdio: ["ignore", observe ? "pipe" : "ignore", "inherit", "ipc"],
        env: {
          ...process.env,
          DATABASE_URL: url.href,
          DATABASE_SSL: "disable",
          NODE_ENV: "production",
          ACADEMY_MONITOR: observe ? "1" : "0",
          ACADEMY_SAMPLE: observe ? "1" : "0",
          ACADEMY_LOG_PER_MIN: "2000",
          ADMIN_TOTP_KEYS: JSON.stringify({
            "owner@example.test": "A".repeat(32),
          }),
          RESEND_API_KEY: burst ? "fixture" : "",
          RESEND_FROM_EMAIL: burst ? "fixture@example.test" : "",
        },
      },
    );
    if (observe)
      createInterface({ input: server.stdout }).on("line", (line) => {
        if (line.startsWith('{"event":"http"')) events.push(JSON.parse(line));
      });
    server.on("message", (v) => {
      if (v.mockMail) mockMail++;
      if (v.runtime) runtime.push(v.runtime);
      if (v.rss) samples.push(v);
      if (v.deriveMs !== undefined) derivations.push(v.deriveMs);
    });
  }
  let samples = [];
  const derivations = [];
  startServer(process.env.PERF_LOCAL_BUILD);
  async function ready() {
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(origin + "/api/health")).ok) break;
      } catch {}
      await sleep(100);
    }
  }
  await ready();
  const routes = {
    home: ["/"],
    catalog: ["/courses"],
    content: ["/api/content"],
    directory: ["/instructors"],
    person: ["/instructors/person-1"],
    course: ["/courses/test-1"],
    dashboard: ["/dashboard", student],
    learning: ["/learn/test-1", student],
    instructor: ["/instructor?tab=overview", student],
    admin: ["/control", admin],
    overview: ["/control/teaching?tab=overview", admin],
    promos: ["/control/teaching?tab=promos", admin],
    sales: ["/control/teaching?tab=sales", admin],
    requests: ["/control/teaching?tab=requests", admin],
    people: ["/control/teaching?tab=people", admin],
    students: ["/api/admin/students?page=1", admin],
    financeAPI: [
      "/api/teaching",
      admin,
      { action: "report", context: "admin", tab: "overview" },
    ],
  };
  const round = (n) => Math.round(n * 10) / 10;
  function pct(values, p = 0.5) {
    return round(
      [...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1],
    );
  }
  const observedIds = [];
  async function request([path, cookie, body, expected = 200]) {
    const t = performance.now();
    const r = await fetch(origin + path, {
      headers: {
        cookie: cookie || "",
        origin,
        "Content-Type": "application/json",
      },
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
      redirect: "manual",
      signal: AbortSignal.timeout(30000),
    });
    const first = performance.now() - t,
      buf = await r.arrayBuffer();
    assert.equal(r.status, expected, path + " status " + r.status);
    if (process.argv.includes("--observe")) {
      const id = r.headers.get("x-academy-request-id");
      assert.match(id ?? "", /^[0-9a-f-]{36}$/);
      observedIds.push(id);
    }
    return { ms: performance.now() - t, first, bytes: buf.byteLength };
  }
  const summary = (list) => {
    const ms = list.map((x) => x.ms);
    return {
      n: list.length,
      p50: pct(ms),
      p95: pct(ms, 0.95),
      p99: pct(ms, 0.99),
      ttfb: pct(list.map((x) => x.first)),
      bytes: list[0].bytes,
    };
  };
  if (burst) {
    for (const size of [2, 4, 8]) {
      const start = performance.now();
      const list = await Promise.all(
        Array.from({ length: size }, (_, i) =>
          request([
            "/api/auth/signup",
            null,
            {
              fullName: "Synthetic Student",
              studyYear: 1,
              university: "Test University",
              faculty: "Engineering",
              email: "registration" + size + "-" + i + "@example.test",
              phone: "011000000" + size + i,
              password,
            },
            202,
          ]),
        ),
      );
      log("signup" + size, {
        ...summary(list),
        duration: round(performance.now() - start),
      });
    }
    await sleep(200);
    assert.equal(mockMail, 14);
    log("mockMail", mockMail);
    return;
  }
  if (process.argv.includes("--ramp")) {
    const { ramp } = await import("./performance-load.mjs");
    return ramp({ db, routes, log, events, samples, runtime, pct, request });
  }
  if (process.argv.includes("--observe")) {
    for (const k of [
      "home",
      "catalog",
      "dashboard",
      "admin",
      "overview",
      "financeAPI",
      "people",
      "sales",
    ])
      await request(routes[k]);
    await sleep(300);
    log("http", events);
    assert.equal(observedIds.length, 8);
    assert.ok(observedIds.every((id) => events.some((e) => e.id === id)));
    assert.ok(
      events.some(
        (e) =>
          e.route === "/api/teaching" &&
          e.role === "admin" &&
          typeof e.beginMs === "number",
      ),
    );
    assert.equal(new Set(events.map((e) => e.id)).size, events.length);
    return;
  }
  if (process.argv.includes("--devices")) {
    const { devices } = await import("./performance-browser.mjs");
    return devices({ origin, routes, admin, student, log, password });
  }
  if (process.argv.includes("--endurance")) {
    return endurance({
      db,
      routes,
      origin,
      request,
      admin,
      student,
      samples,
      runtime,
      log,
      pct,
    });
  }
  if (process.argv.includes("--assets")) {
    browser = await chromium.launch({
      executablePath: process.env.CAMPUS_BROWSER_PATH,
    });
    const tab = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    for (const path of ["/", "/courses"]) {
      await tab.goto(origin + path);
      await sleep(1000);
      log(
        "assets" + path,
        await tab.evaluate(
          () =>
            performance
              .getEntriesByType("resource")
              .filter((r) => r.name.includes("?sample=")).length,
        ),
      );
    }
    log("adminPicker", await request(["/api/admin/courses", admin]));
    log("titlesOnly", await request(["/api/admin/courses?titles=1", admin]));
    await db`insert into assignments(course_id,module_id,lesson_id,title,description) select m.course_id,m.id,l.id,'Exam','Fixture' from course_modules m join lessons l on l.module_id=m.id where m.course_id=1 order by l.id limit 1`;
    const picker = await request([
      "/api/admin/courses?targets=assignment",
      admin,
    ]);
    log("scopedPicker", picker);
    log("openEditor", await request(["/api/admin/courses?courseId=1", admin]));
    assert.ok(picker.bytes < 10000);
    await tab.context().addCookies(
      admin.split("; ").map((pair) => ({
        name: pair.split("=")[0],
        value: pair.split("=")[1],
        url: origin,
      })),
    );
    tab.setDefaultTimeout(5500);
    await tab.goto(origin + "/control/assignments");
    await tab.locator(".assignment-row .admin-actions button").first().click();
    const modal = tab.getByRole("dialog");
    await modal.locator("select[name=lessonId]").waitFor();
    assert.equal(
      await modal.locator("select[name=lessonId]").inputValue(),
      "1",
    );
    await modal.locator("select[name=courseId]").selectOption("2");
    await modal
      .locator('select[name=moduleId] option[value="2"]')
      .waitFor({ state: "attached" });
    assert.equal(await modal.locator("select[name=lessonId]").inputValue(), "");
    assert.equal(
      await modal.locator("select[name=moduleId] option").count(),
      9,
    );
    log("editorSelection", "passed");
    return;
  }
  const signIn = (n) =>
    request([
      "/api/auth/signin",
      null,
      { email: "p" + n + "@example.test", password },
    ]);
  if (process.argv.includes("--auth-series")) {
    const { authSeries } = await import("./performance-load.mjs");
    const restart = async (directory) => {
      const exited = once(server, "exit");
      server.kill();
      await exited;
      startServer(directory);
      await ready();
    };
    return authSeries({
      routes,
      request,
      signIn,
      log,
      samples,
      events,
      derivations,
      restart,
    });
  }
  if (loginOnly) {
    // Fresh synthetic users. Keep the entire run below the normal IP budget.
    await signIn(2);
    await signIn(3);
    const durations = [];
    await sleep(200);
    derivations.length = 0;
    const cpu = samples.at(-1).cpu;
    for (let start = 4; start <= 12; start += 4) {
      const group = await Promise.all(
        Array.from({ length: 4 }, (_, i) => signIn(start + i)),
      );
      durations.push(...group);
    }
    await sleep(120);
    log("loginOnly", {
      ...summary(durations),
      cpuMs: Math.round((samples.at(-1).cpu - cpu) / 1000),
      elapsed: durations.map((entry) => round(entry.ms)),
      derivationMs: derivations.map(round),
    });
    return;
  }
  for (const [key, route] of Object.entries(routes)) {
    const cold = await request(route),
      list = [];
    for (
      let i = 0;
      i < (key === "content" || key === "financeAPI" ? 30 : 8);
      i++
    )
      list.push(await request(route));
    log(key, { cold: round(cold.ms), ...summary(list) });
  }
  log("login4", summary(await Promise.all([2, 3, 4, 5].map(signIn))));
  const mix = [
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
  ];
  for (const c of [1, 4, 10]) {
    const list = [];
    await sleep(200);
    const cpu = samples.at(-1).cpu;
    samples = [];
    const start = performance.now();
    let cursor = 0;
    await Promise.all(
      Array.from({ length: c }, async () => {
        while (cursor < 40) {
          const route = routes[mix[cursor++ % mix.length]];
          list.push(await request(route));
        }
      }),
    );
    const ms = performance.now() - start;
    await sleep(120);
    log("c" + c, {
      ...summary(list),
      rps: round(40000 / ms),
      cpuMs: Math.round((samples.at(-1).cpu - cpu) / 1000),
      rss: Math.max(...samples.map((s) => s.rss)),
      maxLag: Math.max(...samples.map((s) => s.lag)),
    });
  }
  if (!process.env.CAMPUS_BROWSER_PATH) return;
  browser = await chromium.launch({
    executablePath: process.env.CAMPUS_BROWSER_PATH,
  });
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
  });
  await page.context().addCookies(
    [student, ...admin.split("; ")].map((pair) => ({
      name: pair.split("=")[0],
      value: pair.split("=")[1],
      url: origin,
    })),
  );
  await page.addInitScript(() => {
    window.perf = { lcp: 0, cls: 0, tbt: 0, interaction: 0 };
    for (const type of [
      "largest-contentful-paint",
      "layout-shift",
      "longtask",
      "event",
    ])
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) {
          if (type === "largest-contentful-paint")
            window.perf.lcp = e.startTime;
          if (type === "layout-shift" && !e.hadRecentInput)
            window.perf.cls += e.value;
          if (type === "longtask")
            window.perf.tbt += Math.max(0, e.duration - 50);
          if (type === "event" && e.interactionId)
            window.perf.interaction = Math.max(
              e.duration,
              window.perf.interaction,
            );
        }
      }).observe({ type, buffered: true, durationThreshold: 16 });
  });
  const session = await page.context().newCDPSession(page);
  let errors = 0;
  page.on("pageerror", () => errors++);
  page.on("response", (r) => {
    if (r.status() >= 400) errors++;
  });
  if (process.argv.includes("--typing")) {
    await page.addInitScript(() => {
      window.slowest = null;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (!e.interactionId || e.duration <= (window.slowest?.ms ?? 0))
            continue;
          window.slowest = {
            event: e.name,
            ms: e.duration,
            inputDelay: Math.round(e.processingStart - e.startTime),
            processing: Math.round(e.processingEnd - e.processingStart),
            presentation: Math.round(
              e.startTime + e.duration - e.processingEnd,
            ),
          };
        }
      }).observe({ type: "event", durationThreshold: 16, buffered: true });
    });
    for (let n = 0; n < 6; n++) {
      for (const target of ["catalog", "plain"]) {
        await page.goto(
          target === "catalog"
            ? origin + "/courses"
            : "data:text/html,<input name=q>",
        );
        await sleep(1250);
        const input = page.locator("input[name=q]");
        await input.pressSequentially("Course", { delay: 30 });
        assert.equal(await input.inputValue(), "Course");
        await sleep(650);
        log(
          target + n,
          await page.evaluate(() => ({
            slowest: window.slowest,
            tbt: window.perf.tbt,
            visible: document.visibilityState,
          })),
        );
      }
    }
    assert.equal(errors, 0);
    return;
  }
  for (const key of [
    "home",
    "catalog",
    "dashboard",
    "admin",
    "overview",
    "promos",
    "instructor",
    "directory",
  ]) {
    await page.goto(origin + routes[key][0]);
    await sleep(1250);
    if (key === "catalog") {
      await page
        .locator("input[name=q]")
        .pressSequentially("Course", { delay: 30 });
      await sleep(180);
    }
    const data = await page.evaluate(() => {
      const res = performance.getEntriesByType("resource"),
        scripts = res.filter((r) => r.name.split("?")[0].endsWith(".js"));
      return {
        ...window.perf,
        rsc: res.filter((r) => r.name.includes("_rsc=")).length,
        nodes: document.querySelectorAll("*").length,
        requests: res.length + 1,
        duplicates: res.length - new Set(res.map((r) => r.name)).size,
        js: scripts.reduce((s, x) => s + x.decodedBodySize, 0),
        transfer: res.reduce(
          (s, x) => s + x.transferSize,
          performance.getEntriesByType("navigation")[0].transferSize,
        ),
      };
    });
    log("browser-" + key, data);
    if (process.argv.includes("--check")) {
      assert.ok(data.js < 650000, "route JS regression: " + key);
      if (key === "catalog")
        assert.ok(
          data.nodes < 650 && data.rsc < 15,
          "catalog rendered or prefetched too much",
        );
    }
  }
  for (let pass = 0; pass < 3; pass++) {
    for (const key of [
      "overview",
      "sales",
      "instructor",
      "dashboard",
      "catalog",
      "learning",
    ]) {
      await page.goto(origin + routes[key][0]);
      await sleep(110);
    }
    await session.send("HeapProfiler.collectGarbage");
    const heap = await session.send("Runtime.getHeapUsage");
    log("session" + pass, {
      heap: heap.usedSize,
      errors,
      ...(await session.send("Memory.getDOMCounters")),
    });
  }
  if (process.argv.includes("--soak")) {
    for (let n = 1; n <= 10; n++) {
      await page.goto(origin + "/control/teaching?tab=overview&lang=en");
      await page.locator(".teaching-subtab").nth(1).click();
      await page.waitForURL((u) => u.searchParams.get("tab") !== "overview");
      await page.goto(origin + "/dashboard");
      await page.locator(".student-month-card .secondary-btn").first().click();
      await page.waitForURL("**/learn/test-1");
      await sleep(700);
      if (n % 2 === 0) {
        await session.send("HeapProfiler.collectGarbage");
        log("cycle" + n, {
          heap: (await session.send("Runtime.getHeapUsage")).usedSize,
          errors,
          ...(await session.send("Memory.getDOMCounters")),
        });
      }
    }
  }
  assert.equal(errors, 0);
}
