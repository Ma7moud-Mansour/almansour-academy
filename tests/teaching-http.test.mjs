import { test } from "node:test";
import assert from "node:assert/strict";
import {
  randomUUID,
  randomBytes,
  createHash,
  createHmac,
  pbkdf2Sync,
} from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import net from "node:net";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { chromium } from "playwright-core";

const maintenance = process.env.CAMPUS_TEST_DATABASE_URL;
test(
  "production owner MFA, activation, export isolation and responsive course submission",
  { timeout: 150000, skip: !maintenance },
  async (t) => {
    const url = new URL(maintenance);
    assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
    const root = postgres(url.href, { max: 1 }),
      name = "teaching_http_" + randomUUID().replaceAll("-", "");
    await root`create database ${root(name)}`;
    url.pathname = "/" + name;
    const db = postgres(url.href, { max: 1, onnotice: () => {} });
    let server, browser;
    t.after(async () => {
      await browser?.close();
      if (server && server.exitCode === null) {
        const exit = once(server, "exit");
        server.kill();
        await exit;
      }
      await db.end();
      await root`drop database ${root(name)} with (force)`;
      await root.end();
    });
    await migrate(drizzle(db), { migrationsFolder: "./drizzle-pg" });
    const email = "owner@example.test",
      password = randomUUID();
    const secret = randomBytes(20),
      alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    const key = Array.from(secret, (n) => n.toString(2).padStart(8, "0"))
      .join("")
      .match(/.{5}/g)
      .map((s) => alphabet[parseInt(s, 2)])
      .join("");
    const probe = net.createServer();
    probe.listen(0, "127.0.0.1");
    await once(probe, "listening");
    const port = probe.address().port;
    await new Promise((resolve) => probe.close(resolve));
    const origin = "http://127.0.0.1:" + port;
    server = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "-H",
        "127.0.0.1",
        "-p",
        String(port),
      ],
      {
        windowsHide: true,
        stdio: ["ignore", "ignore", "inherit"],
        env: {
          ...process.env,
          NODE_ENV: "production",
          DATABASE_URL: url.href,
          DATABASE_SSL: "disable",
          ADMIN_BOOTSTRAP_EMAIL: email,
          ADMIN_BOOTSTRAP_PASSWORD: password,
          ADMIN_TOTP_KEYS: JSON.stringify({ [email]: key }),
          RESEND_API_KEY: "",
        },
      },
    );
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(origin + "/api/health")).ok) break;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    const api = (body, cookie = "", path = "/api/teaching") =>
      fetch(origin + path, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie, origin },
        body: JSON.stringify(body),
      });
    const login = (otp) =>
      api({ email, password, otp }, "", "/api/admin/signin");
    assert.equal((await login()).status, 401);
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
    const hash = createHmac("sha1", secret).update(counter).digest();
    const otp = String(
      (hash.readUInt32BE(hash[19] & 15) & 0x7fffffff) % 1000000,
    ).padStart(6, "0");
    const response = await login(otp);
    assert.equal(response.status, 200);
    assert.equal((await login(otp)).status, 401);
    const owner = response.headers
      .getSetCookie()
      .map((s) => s.split(";")[0])
      .join("; ");
    const token = randomUUID();
    let student = "student_session=" + token;
    const studentPassword = randomUUID(),
      salt = randomBytes(16);
    const studentHash = pbkdf2Sync(studentPassword, salt, 600000, 32, "sha256");
    await db`insert into students(full_name,email,phone,study_year,faculty,university,password_hash,password_salt,email_verified_at)
 values('Instructor','test@example.test','01012345678',1,'Engineering','Test',${studentHash.toString("base64url")},${salt.toString("base64url")},now())`;
    await db`insert into student_sessions(student_id,token_hash,expires_at) values(1,${createHash("sha256").update(token).digest("base64url")},now()+interval '1 hour')`;
    const invite = {
      context: "admin",
      action: "invite",
      name: "Teacher",
      email: "test@example.test",
      notice: "Agreement",
      rate: "15",
      budget: "0",
      policy: "shared",
    };
    assert.equal((await api(invite, student)).status, 403);
    const data = await (await api(invite, owner)).json();
    assert.ok(data.invite, data.error);
    assert.equal(
      (await api({ action: "export", tab: "people" }, student)).status,
      400,
    );
    const accept = {
      action: "accept",
      token: data.invite.split("#")[1],
      terms: 1,
      name: "Teacher",
      agree: "yes",
    };
    assert.equal((await api(accept, student)).status, 200);
    await t.test(
      "suspension revokes all student, teacher and ambassador sessions",
      async () => {
        await db`insert into campus_profiles(student_id,university,code) values(1,'Test','EMQA001')`;
        const update = (active, cookie = owner) =>
          fetch(origin + "/api/admin/students", {
            method: "PUT",
            headers: { cookie, origin, "Content-Type": "application/json" },
            body: JSON.stringify({
              id: 1,
              fullName: "Test Instructor",
              phone: "01012345678",
              studyYear: 1,
              faculty: "Engineering",
              university: "Test",
              active,
            }),
          });
        const signIn = async () => {
          const res = await api(
            {
              email: "test@example.test",
              password: studentPassword,
              rememberMe: true,
            },
            "",
            "/api/auth/signin",
          );
          assert.equal(res.status, 200);
          return res.headers.getSetCookie()[0].split(";")[0];
        };
        const check = async (cookie, allowed) => {
          const headers = { cookie };
          const me = await (
            await fetch(origin + "/api/auth/me", { headers })
          ).json();
          assert.equal(me.student?.id ?? null, allowed ? 1 : null);
          const teaching = await api(
            { action: "export", tab: "courses" },
            cookie,
          );
          assert.equal(teaching.status, allowed ? 200 : 401);
          if (allowed)
            assert.match(teaching.headers.get("cache-control"), /no-store/);
          const report = await fetch(
            origin + "/api/campus/report?type=ledger",
            { headers },
          );
          assert.equal(report.status, allowed ? 200 : 401);
          await report.text();
        };
        const second = await signIn();
        assert.equal((await update(false, student)).status, 401);
        assert.equal((await update(true)).status, 200);
        await check(student, true);
        await check(second, true);
        assert.equal((await update(false)).status, 200);
        assert.equal(
          (await db`select id from student_sessions where student_id=1`).length,
          0,
        );
        await check(student, false);
        // A session retained by the previous release on an already disabled account.
        const old = randomUUID();
        await db`insert into student_sessions(student_id,token_hash,expires_at)
        values(1,${createHash("sha256").update(old).digest("base64url")},now()+interval '1 hour')`;
        assert.equal((await update(true)).status, 200);
        for (const cookie of [student, second, "student_session=" + old])
          await check(cookie, false);
        student = await signIn();
        await check(student, true);
      },
    );
    assert.equal(
      (await api({ action: "export", tab: "audit" }, student)).status,
      400,
    );
    for (const [cookie, path] of [
      [owner, "/control/teaching?tab=people"],
      [student, "/instructor?tab=courses"],
    ]) {
      const html = await (
        await fetch(origin + path, { headers: { cookie } })
      ).text();
      assert.match(html, /campus-admin teaching/);
    }
    if (!process.env.CAMPUS_BROWSER_PATH) return;
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CAMPUS_BROWSER_PATH,
    });
    const page = await browser.newPage({ timezoneId: "Africa/Cairo" });
    await page.addInitScript({ path: "node_modules/axe-core/axe.min.js" });
    page.setDefaultTimeout(8000);
    await page.context().addCookies(
      [student, ...owner.split("; ")].map((pair) => ({
        name: pair.split("=")[0],
        value: pair.split("=")[1],
        url: origin,
      })),
    );
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 880 });
      for (const path of [
        "/control/teaching?tab=people",
        "/instructor?tab=courses",
      ]) {
        await page.goto(origin + path);
        await page.locator(".teaching").waitFor();
        const issues = await page.evaluate(async () => {
          const audit = await window.axe.run(
            document.querySelector(".teaching"),
            { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] },
          );
          return audit.violations.map((v) => [
            v.id,
            v.nodes.map((n) => n.target),
          ]);
        });
        assert.deepEqual(issues, []);
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 2,
          ),
          path + " width " + width,
        );
      }
    }
    await page.locator(".teaching-action summary").first().click();
    for (const [name, value] of Object.entries({
      title: "QA course",
      description: "Local synthetic test",
      price: "500",
      "lesson.module": "First",
      "lesson.title": "Hello",
      "lesson.text": "Text",
      reason: "Review",
    }))
      await page
        .locator('.teaching-action [name="' + name + '"]')
        .first()
        .fill(value);
    await page.getByRole("button", { name: "تقديم كورس جديد" }).click();
    await page.getByText("تم الحفظ ✓").waitFor();
    await page.goto(origin + "/control/teaching?tab=requests");
    await page.locator("summary").filter({ hasText: "مراجعة" }).first().click();
    await page.locator(".teaching-action select").selectOption("approved");
    await page.locator("[name=feedback]").fill("Approved");
    page.on("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "مراجعة" }).click();
    await page.getByText("approved", { exact: true }).first().waitFor();
    const [course] = await db`select id,slug,published from courses`;
    assert.equal(course.published, true);
    for (const [suffix, expected] of [
      ["", 1],
      ["?editor=legacy", 0],
    ]) {
      const list = await fetch(origin + "/api/admin/courses" + suffix, {
        headers: { cookie: owner },
      });
      assert.equal((await list.json()).courses.length, expected);
    }
    await db`insert into students(full_name,email,phone,study_year,faculty,university,password_hash,password_salt)
    select 'Page '||n,'page'||n||'@example.test','011'||lpad(n::text,8,'0'),1,'Test','University','x','x' from generate_series(1,1000)n`;
    const fetchList = async (path) =>
      (
        await fetch(origin + "/api/admin/" + path, {
          headers: { cookie: owner },
        })
      ).json();
    const sample = performance.now();
    const first = await fetchList("students");
    assert.equal(first.students.length, 25);
    assert.ok(first.hasMore);
    assert.equal((await fetchList("students?page=41")).students.length, 1);
    assert.equal((await fetchList("students?q=page987%40")).students.length, 1);
    t.diagnostic(
      "1001 students, first/last/search HTTP total ms " +
        Math.round(performance.now() - sample),
    );
    await db`insert into courses(title,slug,description) select 'Lesson '||n,'legacy-'||n,'fixture' from generate_series(1,51)n`;
    const last = await fetchList("courses?editor=legacy&page=3");
    assert.equal(last.courses.length, 1);
    assert.equal(last.hasMore, false);
    const staff = await browser.newPage();
    const staffToken = randomUUID();
    const [user] =
      await db`insert into admins(full_name,email,role,password_hash,password_salt) values('Staff','staff@example.test','admin','x','x') returning id`;
    await db`insert into admin_sessions(admin_id,token_hash,expires_at) values(${user.id},${createHash("sha256").update(staffToken).digest("base64url")},now()+interval '1 hour')`;
    await staff
      .context()
      .addCookies([{ name: "admin_session", value: staffToken, url: origin }]);
    await staff.goto(origin + "/control/courses");
    await staff.locator(".month-admin-card").first().waitFor();
    assert.equal(await staff.locator(".month-admin-card button").count(), 0);
    await staff.waitForLoadState("networkidle");
    await staff.close();
    await page.goto(origin + "/control/quizzes");
    await page.locator(".assignment-month .add-question").first().click();
    await page.locator("[name=title]").fill("Calendar");
    await page.locator("textarea[name=description]").fill("Cairo");
    await page.locator("[name=availableFrom]").fill("2026-01-15T12:00");
    await page.locator("[name=availableUntil]").fill("2026-07-15T12:00");
    const saved = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/admin/quizzes") &&
        r.request().method() === "POST",
    );
    await page.locator("form .save-button").click();
    const { item } = await (await saved).json();
    assert.equal(item.availableFrom, "2026-01-15T10:00:00.000Z");
    assert.equal(item.availableUntil, "2026-07-15T09:00:00.000Z");
    const grant = { studentId: 1, courseId: course.id };
    assert.equal(
      (await api(grant, owner, "/api/admin/student-access")).status,
      400,
    );
    assert.equal(
      (
        await api(
          { ...grant, freeGrant: true },
          owner,
          "/api/admin/student-access",
        )
      ).status,
      200,
    );
    const [lesson] = await db`select * from lessons`;
    const progress = await api(
      { lessonId: lesson.id, completed: true },
      student,
      "/api/student/progress",
    );
    assert.equal((await progress.json()).progressPercent, 100);
    await db.begin(async (tx) => {
      await tx`select set_config('teaching.review','approved',true)`;
      await tx`insert into lessons(module_id,title,description,slug,published) values(${lesson.module_id},'second','intro','second',true)`;
    });
    const [updated] = await db`select * from enrollments`;
    assert.equal(updated.progress_percent, 50);
    assert.equal(updated.status, "active");
    const guest = await browser.newPage();
    await guest.addInitScript({ path: "node_modules/axe-core/axe.min.js" });
    const problems = [];
    async function check(tab, path) {
      for (const width of [375, 1366]) {
        await tab.setViewportSize({ width, height: 880 });
        await tab.goto(origin + path);
        await tab.evaluate(() => document.fonts.ready);
        const issues = await tab.evaluate(async () =>
          (
            await window.axe.run({
              runOnly: ["color-contrast", "aria-prohibited-attr"],
            })
          ).violations.flatMap((v) =>
            v.nodes.map((n) => [v.id, n.target, n.failureSummary]),
          ),
        );
        if (issues.length) problems.push({ path, width, issues });
      }
    }
    for (const path of ["/", "/courses", "/signup", "/control/login"])
      await check(guest, path);
    await guest.close();
    await check(page, "/control/courses");
    await check(page, "/dashboard");
    await check(page, "/learn/" + course.slug + "/lessons/" + lesson.slug);
    for (const [kind, plural] of [
      ["quiz", "quizzes"],
      ["assignment", "assignments"],
    ]) {
      const [a] =
        await db`insert into ${db(plural)}(course_id,title,description,status,max_attempts,duration_minutes,available_until) values(${course.id},'Assessment','Test','published',3,30,now()+interval '2 minutes') returning *`;
      const path = "/api/student/assessments/" + kind + "/" + a.id;
      const start = () =>
        fetch(origin + path, {
          method: "PATCH",
          headers: { cookie: student, origin },
        });
      assert.equal((await start()).status, 409);
      const [q] =
        await db`insert into ${db(kind + "_questions")}(${db(kind + "_id")},question,points) values(${a.id},'Question',1) returning id`;
      await db`insert into ${db(kind + "_options")}(question_id,option_text,correct) values(${q.id},'Yes',true),(${q.id},'No',false)`;
      await assert.rejects(
        db`delete from ${db(kind + "_questions")} where id=${q.id}`,
        /version/,
      );
      await check(page, "/learn/" + course.slug + "/" + plural + "/" + a.id);
      for (let i = 0; i < 2; i++) {
        await page.getByRole("button", { name: "بدء محاولة جديدة" }).click();
        const yes = page.getByRole("radio").first();
        await yes.waitFor();
        assert.equal(await yes.isChecked(), false);
        await yes.check();
        if (i === 0) {
          await page.route(origin + path, (route) => route.abort(), {
            times: 1,
          });
          await page
            .getByRole("button", { name: "تسليم الإجابات", exact: true })
            .click();
          await page.getByRole("button", { name: "تسليم الآن" }).click();
          await page.getByText(/إجاباتك ما زالت محفوظة/).waitFor();
          assert.ok(await yes.isChecked());
        }
        await page
          .getByRole("button", { name: "تسليم الإجابات", exact: true })
          .click();
        await page.getByRole("button", { name: "تسليم الآن" }).click();
        await page.getByRole("button", { name: "بدء محاولة جديدة" }).waitFor();
      }
      await assert.rejects(
        db`update ${db(kind + "_questions")} set question='change'`,
        /version/,
      );
      await assert.rejects(db`delete from ${db(kind + "_options")}`, /version/);
      await assert.rejects(
        db`delete from ${db(plural)} where id=${a.id}`,
        /version/,
      );
      const read = async () =>
        (await fetch(origin + path, { headers: { cookie: student } })).json();
      assert.equal(
        (await read()).history[1].review[0].selectedOptions[0],
        "Yes",
      );
      assert.equal((await start()).status, 200);
      const active = (await read()).activeAttempt;
      assert.equal(
        Date.parse(active.expiresAt),
        new Date(a.available_until).getTime(),
      );
      await db`update ${db(plural)} set available_until=now()-interval '1 second' where id=${a.id}`;
      assert.equal(
        (await api({ attemptId: active.id, answers: [] }, student, path))
          .status,
        409,
      );
      assert.equal((await read()).history[0].status, "expired");
    }
    assert.deepEqual(problems, []);
    await db`insert into campus_orders(student_id,course_id,base,discount,due,status,expires,created_at) values(2,${course.id},50000,0,50000,'pending',now()-interval '1 hour',now()-interval '25 hours')`;
    await page.waitForLoadState("networkidle");
    await page.goto(origin + "/control/ambassadors?tab=orders");
    await page.getByText(/منتهي/).first().waitFor();
    assert.equal(await page.getByText("تأكيد استلام السداد").count(), 0);
    assert.equal(
      (
        await api(
          {
            context: "admin",
            action: "status",
            id: 1,
            status: "suspended",
            reason: "End contract",
          },
          owner,
        )
      ).status,
      200,
    );
    assert.equal(
      (await api({ action: "report", tab: "sales" }, student)).status,
      400,
    );
    await page.goto(origin + "/learn/" + course.slug);
    await page.getByRole("heading", { name: "QA course" }).waitFor();
    await page.waitForLoadState("networkidle");
    assert.equal(
      (await db`select published from courses where id=${course.id}`)[0]
        .published,
      false,
    );
  },
);
