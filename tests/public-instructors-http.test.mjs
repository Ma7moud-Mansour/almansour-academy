import test from "node:test";
import { checkUi } from "./ui-regression.mjs";
import assert from "node:assert/strict";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import net from "node:net";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import sharp from "sharp";
import { chromium } from "playwright-core";
import { join } from "node:path";

const maintenance = process.env.CAMPUS_TEST_DATABASE_URL;
test(
  "public instructor lifecycle on production Next and disposable PostgreSQL",
  { skip: !maintenance, timeout: 210000 },
  async (t) => {
    const url = new URL(maintenance);
    assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
    const root = postgres(url.href, { max: 1 }),
      name = "profiles_" + randomUUID().replaceAll("-", "");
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
    const probe = net.createServer();
    probe.listen(0, "127.0.0.1");
    await once(probe, "listening");
    const port = probe.address().port,
      origin = "http://127.0.0.1:" + port;
    await new Promise((resolve) => probe.close(resolve));
    const email = "owner@example.test",
      secret = Buffer.alloc(20);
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
          ADMIN_TOTP_KEYS: JSON.stringify({ [email]: "A".repeat(32) }),
        },
      },
    );
    const get = (path, opts) => fetch(origin + path, opts);
    for (let i = 0; i < 100; i++) {
      try {
        if ((await get("/api/health")).ok) break;
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    const hash = (key) => createHash("sha256").update(key).digest("base64url");
    const token = randomUUID(),
      session = randomUUID();
    const owner =
        "admin_session=" +
        token +
        "; admin_factor=" +
        createHmac("sha256", secret)
          .update("admin-session:" + token)
          .digest("hex"),
      student = "student_session=" + session;
    await db`insert into admins(full_name,email,role,password_hash,password_salt) values('Owner',${email},'super_admin','x','x')`;
    await db`insert into admin_sessions(admin_id,token_hash,expires_at) values(1,${hash(token)},now()+interval '1 hour')`;
    await db`insert into students(full_name,email,phone,study_year,faculty,university,password_hash,password_salt,email_verified_at)
 select 'Private '||n,'private'||n||'@example.test','0100000000'||n,1,'Faculty','University','x','x',now() from generate_series(1,6)n`;
    await db`insert into student_sessions(student_id,token_hash,expires_at) values(1,${hash(session)},now()+interval '1 hour')`;
    await db`insert into teaching_profiles(name,email,student,status,accepted) select full_name,email,id,'active',now() from students where id<=4 order by id`;
    await db`insert into teaching_terms(teacher,rate,shared,referral,budget,notice,creator) select id,1500,true,'shared',0,'private agreement',1 from teaching_profiles`;
    await db`insert into courses(title,slug,description,published,status) select 'Course '||n,'test-'||n,'Public description',n<>3,(case when n=3 then 'draft' else 'published' end)::course_status from generate_series(1,4)n`;
    await db`insert into teaching_courses(course,teacher,version,selling) select id,1,1,id<=2 from courses`;
    await db`insert into enrollments(student_id,course_id,status) values(5,1,'active'),(5,2,'completed'),(6,1,'cancelled'),(6,2,'suspended')`;

    await t.test(
      "mobile focus, reports, loading states, draft restore and recruitment CLS",
      { skip: !process.env.CAMPUS_BROWSER_PATH },
      async (t) => {
        browser = await chromium.launch({
          executablePath: process.env.CAMPUS_BROWSER_PATH,
        });
        try {
          await checkUi({ browser, origin, get, student, owner, t });
        } finally {
          await browser.close();
        }
      },
    );
    const action = async (body, cookie = student, expected = 200) => {
      const response = await get("/api/teaching", {
        method: "POST",
        headers: { cookie, origin, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await response.json().catch(() => null);
      assert.equal(
        response.status,
        expected,
        body.action + " " + JSON.stringify(json)?.slice(0, 140),
      );
      return json;
    };
    const admin = (body, teacher = 1, expected = 200) =>
      action({ teacher, context: "admin", ...body }, owner, expected);
    const directory = async (query = "") => {
      const r = await get("/api/instructors" + query);
      assert.equal(r.status, 200);
      return r.json();
    };
    const path = "/instructors/omar-test",
      api = "/api" + path;
    const detail = async () => {
      const r = await get(api);
      assert.equal(r.status, 200);
      return r.json();
    };
    const html = async (p) => (await get(p)).text();
    const content = {
      name: "Omar Test",
      field: "Engineering",
      headline: "Lecturer",
      intro: "Original biography",
      skills: "C++, Algorithms",
      github: "https://github.com/example",
    };
    const settings = {
      action: "public.settings",
      slug: "omar-test",
      show_students: true,
      show_links: true,
      visible: true,
      founder: true,
      featured: true,
      priority: 10,
    };
    const image =
      "data:image/png;base64," +
      (
        await sharp({
          create: {
            width: 200,
            height: 200,
            channels: 3,
            background: "orange",
          },
        })
          .png()
          .toBuffer()
      ).toString("base64");

    await t.test(
      "anonymous access, ownership, protected fields, URL and image validation",
      async () => {
        assert.equal((await get("/instructors")).status, 200);
        assert.equal((await directory()).total, 0);
        assert.match(await html("/instructors"), /ملفات المحاضرين قيد التجهيز/);
        assert.doesNotMatch(await html("/"), /عرض كل المحاضرين/);
        await action({ action: "public.read" }, "", 401);
        await action(
          { action: "public.read", context: "admin", teacher: 1 },
          student,
          403,
        );
        const save = { action: "public.save", version: 0, content };
        for (const bad of [
          { teacher: 2 },
          { content: { ...content, featured: true } },
          { content: { ...content, website: "javascript:alert(1)" } },
          {
            content: {
              ...content,
              github: "https://github.com.example.test/me",
            },
          },
          { content: { ...content, intro: "<script>" } },
          { image: "data:image/png;base64,YWJjZA==" },
          { image: "data:image/svg+xml;base64,YWJjZA==" },
        ])
          await action({ ...save, ...bad }, student, 400);
        await action({ ...settings, version: 0 }, student, 400);
        await action({ ...save, image });
        assert.equal((await action({ action: "public.read" })).status, "draft");
        await action({ ...save, version: 1, action: "public.submit" });
        await action(
          {
            action: "public.review",
            version: 2,
            status: "approved",
            revision: 2,
          },
          student,
          400,
        );
        assert.equal((await get(path + "/photo?v=1")).status, 404);
        await admin({
          action: "public.review",
          version: 2,
          status: "approved",
          revision: 2,
        });
        assert.equal((await get(api)).status, 404);
        await admin({ ...settings, version: 3 });
      },
    );
    await t.test(
      "only approved fields, distinct enrollments, eligible courses, metadata, search and ordering",
      async () => {
        const data = await detail();
        assert.equal(data.instructor.students, 1);
        assert.equal(data.instructor.courseCount, 2);
        assert.equal(data.instructor.github, content.github);
        assert.equal(
          (await get(data.instructor.photo)).headers.get("content-type"),
          "image/webp",
        );
        assert.deepEqual(
          data.courses.map((c) => c.slug),
          ["test-1", "test-2"],
        );
        assert.doesNotMatch(
          JSON.stringify(data),
          /private|commission|account_id|feedback|email|phone|admin|password|teacher|wallet|student_id|@example/i,
        );
        const profileMarkup = await html(path);
        assert.match(profileMarkup, /Original biography/);
        assert.match(profileMarkup, /property="og:title" content="Omar Test/);
        assert.match(
          profileMarkup,
          /rel="canonical" href="[^"]+\/instructors\/omar-test"/,
        );
        assert.match(
          profileMarkup,
          /property="og:image" content="[^"]+\/instructors\/omar-test\/photo\?v=1"/,
        );
        assert.match(profileMarkup, /"@type":"Person"/);
        assert.equal(data.instructor.founder, true);
        assert.equal(data.instructor.featured, true);
        await db`update students set active=false where id=1`;
        assert.equal((await get(path)).status, 404);
        assert.equal((await get(api)).status, 404);
        assert.equal((await directory()).total, 0);
        await db`update students set active=true where id=1`;
        assert.doesNotMatch(await html("/courses"), /test-4.*Course 4/);
        assert.doesNotMatch(await html(path), /test-3|test-4/);
        assert.match(await html(path), /application\/ld\+json/);
        assert.match(await html("/courses/test-1"), /omar-test/);
        assert.match(await html("/sitemap.xml"), /omar-test/);
        assert.match(await html("/"), /Original biography/);
        for (const id of [2, 3, 4]) {
          await admin(
            {
              action: "public.submit",
              version: 0,
              content: {
                name: "Test " + id,
                field: "Arts",
                headline: "Professor",
                intro: "Introduction " + id,
              },
            },
            id,
          );
          const { revision } = await admin({ action: "public.read" }, id);
          await admin(
            {
              action: "public.review",
              version: 1,
              status: "approved",
              revision,
            },
            id,
          );
          await admin(
            {
              ...settings,
              slug: "test-" + id,
              featured: id === 2,
              priority: id,
              version: 2,
              show_students: false,
              founder: false,
            },
            id,
          );
        }
        assert.deepEqual(
          (await directory()).items.map((p) => p.slug),
          ["test-2", "omar-test", "test-3", "test-4"],
        );
        assert.equal((await directory("?featured=1")).total, 2);
        assert.equal((await directory("?field=Arts")).total, 3);
        for (const q of ["C%2B%2B", "engineering", "omar"])
          assert.equal((await directory("?q=" + q)).total, 1);
        assert.equal((await directory("?q=missing")).total, 0);
        assert.match(
          await html("/instructors?q=missing"),
          /لا توجد نتائج مطابقة/,
        );
        assert.doesNotMatch(
          await html("/instructors/test-2?lang=en"),
          /Skills &amp; expertise|Available courses|Professional links/,
        );
        assert.equal((await directory()).items[0].students, null);
        await admin({ ...settings, version: 3 }, 2, 400);
        await admin(
          { ...settings, version: 3, slug: "محاضر-تجريبي", featured: false },
          4,
        );
        assert.equal((await get("/instructors/محاضر-تجريبي")).status, 200);
        assert.equal((await get("/api/instructors/محاضر-تجريبي")).status, 200);
        assert.equal(
          (
            await action(
              {
                context: "admin",
                action: "report",
                tab: "people",
                publication: "featured",
              },
              owner,
            )
          ).rows.length,
          2,
        );
      },
    );
    await t.test(
      "pending, rejected and stale decisions preserve the previous version",
      async () => {
        const submit = {
          action: "public.submit",
          content: { ...content, intro: "Updated biography" },
        };
        await action({ ...submit, version: 4 });
        assert.equal((await detail()).instructor.intro, content.intro);
        assert.doesNotMatch(await html(path), /Updated biography/);
        const { revision } = await action({ action: "public.read" });
        await admin({
          action: "public.review",
          version: 5,
          status: "rejected",
          revision,
          feedback: "Please revise",
        });
        assert.equal((await detail()).instructor.intro, content.intro);
        assert.equal(
          (await action({ action: "public.read" })).feedback,
          "Please revise",
        );
        await action({ ...submit, version: 6 });
        await admin(
          { action: "public.review", version: 7, status: "approved", revision },
          1,
          400,
        );
        await admin({
          action: "public.review",
          version: 7,
          status: "approved",
          revision: revision + 1,
        });
        assert.equal((await detail()).instructor.intro, submit.content.intro);
      },
    );
    await t.test(
      "desktop and mobile navigation, profile, dashboard preview and accessibility",
      { skip: !process.env.CAMPUS_BROWSER_PATH },
      async () => {
        browser = await chromium.launch({
          headless: true,
          executablePath: process.env.CAMPUS_BROWSER_PATH,
        });
        const page = await browser.newPage();
        page.setDefaultTimeout(6000);
        await page.addInitScript({ path: "node_modules/axe-core/axe.min.js" });
        const problems = [];
        for (const width of [
          320, 360, 375, 390, 768, 1024, 1180, 1366, 1440, 1920,
        ]) {
          await page.setViewportSize({ width, height: 900 });
          await page.goto(origin + "/courses");
          if (width < 1180) await page.locator(".menu-btn").click();
          if (width === 390) {
            assert.equal(
              await page.evaluate(() =>
                document.activeElement.getAttribute("href"),
              ),
              "/",
            );
            await page.keyboard.press("Escape");
            assert.ok(
              await page
                .locator(".menu-btn")
                .evaluate((e) => e === document.activeElement),
            );
            await page.locator(".menu-btn").click();
          }
          await page.locator(".nav-links a[href='/instructors']").click();
          await page
            .locator(".nav-links [aria-current=page][href='/instructors']")
            .waitFor({ state: "attached" });
          for (const [id, route] of Object.entries({
            directory: "/instructors",
            person: path,
            minimal: "/instructors/test-2?lang=en",
            editor: "/instructor?tab=public",
            review: "/control/teaching/1?tab=public",
          })) {
            if (id === "editor")
              await page.context().addCookies(
                [student, ...owner.split("; ")].map((pair) => ({
                  name: pair.split("=")[0],
                  value: pair.split("=")[1],
                  url: origin,
                })),
              );
            await page.goto(origin + route);
            if (["editor", "review"].includes(id)) {
              await page.locator("input[name=headline]").waitFor();
              await page
                .getByRole("button", { name: "معاينة المقترح" })
                .click();
              await page.locator("#instructor-courses").waitFor();
            }
            await page.evaluate(() => document.fonts.ready);
            assert.ok(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth + 1,
              ),
              id + " " + width,
            );
            if (id === "directory" && [360, 1366].includes(width)) {
              const y = await page
                .locator("article h2")
                .first()
                .evaluate((el) => el.getBoundingClientRect().bottom);
              assert.ok(
                y < (width === 360 ? 800 : 768),
                "Instructor name position " + width + " y=" + y,
              );
            }
            if (id === "directory" && width >= 1180)
              assert.ok(
                await page.evaluate(() =>
                  [...document.querySelectorAll(".nav-links>a")].every(
                    (link) => link.offsetHeight < 45,
                  ),
                ),
              );
            if (process.env.DIRECTORY_SHOTS)
              await page.screenshot({
                path: join(process.env.DIRECTORY_SHOTS, id + width + ".png"),
              });
            const issues = await page.evaluate(async () =>
              (
                await window.axe.run(
                  document.querySelector(".teaching") ||
                    document.querySelector("main"),
                  { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] },
                )
              ).violations.map((v) => [
                v.id,
                v.nodes.map((n) => [n.target, n.failureSummary]),
              ]),
            );
            if (issues.length)
              t.diagnostic(id + " " + width + JSON.stringify(issues));
            problems.push(...issues);
          }
        }
        await page.goto(origin + "/instructors?lang=en");
        await page.getByLabel("Specialization").selectOption("Engineering");
        await page.waitForURL("**field=Engineering");
        await page.getByText("Instructors · 1").waitFor();
        await page
          .getByRole("link", { name: /View Profile/ })
          .first()
          .click();
        await page.getByRole("link", { name: /Back to results/ }).click();
        await page.waitForURL(
          (u) =>
            u.searchParams.get("field") === "Engineering" &&
            u.searchParams.get("lang") === "en" &&
            u.hash === "#person-omar-test",
        );
        await page.locator("#person-omar-test:focus").waitFor();
        await page.getByRole("link", { name: "Reset filters" }).click();
        await page.getByText("Instructors · 4").waitFor();
        await page.goto(origin + "/instructor?tab=public&lang=en");
        await page.waitForLoadState("networkidle");
        const picker = page.getByLabel("Portrait", { exact: true });
        const photo = page.getByAltText("Current portrait");
        const original = await sharp({
          create: {
            width: 1800,
            height: 1600,
            channels: 3,
            noise: { type: "gaussian", mean: 128, sigma: 60 },
          },
        })
          .png()
          .toBuffer();
        assert.ok(original.length > 5 * 1024 * 1024);
        await picker.setInputFiles({
          name: "portrait.png",
          mimeType: "image/png",
          buffer: original,
        });
        await page
          .locator('img[alt="Current portrait"][src^="data:image/webp"]')
          .waitFor();
        await page.locator("fieldset:enabled input[type=file]").waitFor();
        const prepared = await photo.getAttribute("src");
        const packed = Buffer.from(prepared.split(",")[1], "base64");
        assert.ok(packed.length <= 320 * 1024);
        assert.ok((await sharp(packed).metadata()).width <= 1600);
        t.diagnostic(
          `Portrait compressed from ${original.length} to ${packed.length} bytes`,
        );
        await picker.setInputFiles({
          name: "invalid.jpg",
          mimeType: "image/jpeg",
          buffer: Buffer.from("invalid"),
        });
        await page
          .getByRole("alert")
          .filter({ hasText: "Cannot process" })
          .waitFor();
        await picker.evaluate((input) => {
          const files = new DataTransfer();
          files.items.add(
            new File([new Uint8Array(15 * 1024 * 1024 + 1)], "large.png", {
              type: "image/png",
            }),
          );
          input.files = files.files;
          input.dispatchEvent(new Event("change", { bubbles: true }));
        });
        await page.getByRole("alert").filter({ hasText: "15 MB" }).waitFor();
        assert.equal(await photo.getAttribute("src"), prepared);
        await page.locator("[name=intro]").fill("Proposed via browser");
        await page.getByRole("button", { name: "Preview proposal" }).click();
        await page
          .getByRole("dialog")
          .getByText("Proposed via browser", { exact: true })
          .waitFor();
        await page.getByRole("button", { name: "Return to editor" }).click();
        assert.equal(
          await page.locator("[name=intro]").inputValue(),
          "Proposed via browser",
        );
        const submission = page.waitForResponse(
          (r) =>
            r.url() === origin + "/api/teaching" &&
            r.request().method() === "POST",
        );
        await page.getByRole("button", { name: "Submit for review" }).click();
        const response = await submission;
        assert.equal(response.status(), 200);
        assert.equal(response.request().postDataJSON().image, prepared);
        assert.ok(response.request().postDataBuffer().length <= 512 * 1024);
        await page.getByText("Pending review", { exact: true }).waitFor();
        await page.goto(origin + "/control/teaching/1?tab=public&lang=en");
        await page.getByText("Review proposal", { exact: true }).waitFor();
        await page
          .getByLabel("Feedback (required for changes or rejection)")
          .fill("Explain the subject");
        await page.getByRole("button", { name: "Request changes" }).click();
        await page.getByText("Changes required", { exact: true }).waitFor();
        await page.goto(origin + "/instructor?tab=public&lang=en");
        await page
          .getByText(/Explain the subject/)
          .first()
          .waitFor();
        assert.equal((await detail()).instructor.intro, "Updated biography");
        assert.deepEqual(problems, []);
      },
    );
    await t.test(
      "slug changes, hiding and suspension revoke links and portraits without deleting access",
      async () => {
        const next = "/instructors/new-slug";
        const { version } = await admin({ action: "public.read" });
        await admin({
          ...settings,
          version,
          slug: "new-slug",
          show_links: false,
        });
        const forwarded = {
          "x-forwarded-host": "elmansour.online",
          "x-forwarded-proto": "https",
        };
        const moved = await get(path + "?lang=en", {
          redirect: "manual",
          headers: forwarded,
        });
        assert.equal(moved.status, 307);
        assert.equal(
          moved.headers.get("location"),
          new URL(
            next + "?lang=en",
            process.env.NEXT_PUBLIC_SITE_URL || "https://elmansour.online",
          ).href,
        );
        assert.equal(
          (await (await get("/api" + next)).json()).instructor.github,
          "",
        );
        await admin({
          ...settings,
          version: version + 1,
          slug: "new-slug",
          visible: false,
        });
        for (const p of [api, "/api" + next, next + "/photo?v=1", next, path])
          assert.equal((await get(p)).status, 404, p);
        const missing = await get(next, { headers: forwarded });
        assert.equal(missing.status, 404);
        assert.equal(missing.headers.get("x-middleware-rewrite"), null);
        assert.doesNotMatch(await missing.text(), /Updated biography/);
        for (const p of [
          "/sitemap.xml",
          "/courses/test-1",
          "/",
          "/api/content",
        ])
          assert.doesNotMatch(
            await html(p),
            /new-slug|omar-test|Updated biography/,
          );
        await admin({ ...settings, version: version + 2, slug: "new-slug" });
        await admin({
          action: "status",
          id: 1,
          status: "suspended",
          reason: "Test restriction",
        });
        assert.equal((await directory("?featured=1")).total, 1);
        assert.equal((await get("/api" + next)).status, 404);
        assert.doesNotMatch(await html("/sitemap.xml"), /new-slug/);
        assert.equal(
          (
            await db`select 1 from enrollments where student_id=5 and status in ('active','completed')`
          ).length,
          2,
        );
        assert.ok(
          (
            await db`select 1 from teaching_audit where action='public.settings' and entity='1'`
          ).length >= 4,
        );
      },
    );
    await t.test(
      "100 matching instructors, deep links and a full last admin page",
      { skip: !process.env.CAMPUS_BROWSER_PATH },
      async () => {
        await db`insert into students(full_name,email,phone,study_year,faculty,university,password_hash,password_salt,email_verified_at)
select 'Batch '||n,'batch'||n||'@example.test','012'||lpad(n::text,8,'0'),1,'Faculty','University','x','x',now() from generate_series(1,100)n`;
        await db`insert into teaching_profiles(name,email,student,status,accepted) select full_name,email,id,'active',now() from students where full_name like 'Batch %'`;
        await db`insert into teaching_terms(teacher,rate,shared,referral,budget,notice,creator) select id,1500,true,'shared',0,'private agreement',1 from teaching_profiles where name like 'Batch %'`;
        await db`insert into teaching_bios(teacher,content,completion,status,submitted,reviewed,reviewer)
select id,jsonb_build_object('name',name,'headline','Lecturer','intro','Introduction','field','Physics'),60,'approved',now(),now(),1 from teaching_profiles where name like 'Batch %'`;
        await db`insert into teaching_slugs(teacher,slug) select id,'batch-'||id from teaching_profiles where name like 'Batch %'`;
        await db`insert into teaching_public(teacher,slug,published,visible) select teacher,slug,b.id,true from teaching_slugs join teaching_bios b using(teacher) where slug like 'batch-%'`;
        const page = await browser.newPage({
          viewport: { width: 390, height: 840 },
        });
        try {
          page.setDefaultTimeout(8000);
          await page.goto(origin + "/instructors?q=Batch&lang=en&page=999");
          await page.waitForURL(
            (u) =>
              u.searchParams.get("page") === "9" &&
              u.searchParams.get("q") === "Batch" &&
              u.searchParams.get("lang") === "en",
          );
          await page.locator("article h2").first().waitFor();
          assert.equal(await page.locator("article h2").count(), 4);
          assert.equal(
            await page.getByRole("link", { name: "Next", exact: true }).count(),
            0,
          );
          await page.goto(origin + "/instructors?q=Batch&lang=en");
          await page
            .getByText(/1–12 \/ 100.*Page 1 \/ 9/)
            .first()
            .waitFor();
          await page
            .getByRole("link", { name: "Next", exact: true })
            .first()
            .click();
          await page.waitForURL((u) => u.searchParams.get("page") === "2");
          const card = page.locator('article a[id^="person-"]').first();
          const id = await card.getAttribute("id");
          await card.click();
          await page.getByRole("link", { name: /Back to results/ }).click();
          await page.waitForURL(
            (u) =>
              u.searchParams.get("q") === "Batch" &&
              u.searchParams.get("page") === "2" &&
              u.hash === "#" + id,
          );
          await page.locator("#" + id + ":focus").waitFor();
          await page.context().addCookies(
            owner.split("; ").map((pair) => ({
              name: pair.split("=")[0],
              value: pair.split("=")[1],
              url: origin,
            })),
          );
          await page.goto(
            origin +
              "/control/teaching?tab=people&search=Batch&lang=en&publication=live&page=4",
          );
          await page.locator(".report-entry").first().waitFor();
          assert.equal(await page.locator(".report-entry").count(), 25);
          assert.equal(await page.locator(".teaching-chip").count(), 2);
          assert.equal(
            await page
              .locator(".campus-pager")
              .getByText("Next", { exact: true })
              .count(),
            0,
          );
          await page
            .getByRole("link", { name: "Instructor profile", exact: true })
            .first()
            .click();
          await page.getByRole("link", { name: /All instructors/ }).click();
          await page.waitForURL(
            (u) =>
              u.searchParams.get("search") === "Batch" &&
              u.searchParams.get("publication") === "live" &&
              u.searchParams.get("page") === "4",
          );
        } finally {
          await page.close();
        }
      },
    );
    await t.test(
      "catalog pages, summaries and lesson access stay scoped",
      async () => {
        await db`insert into courses(title,slug,description,published,status)
         select 'Bench '||n,'bench-'||n,'Lessons',true,'published'
         from generate_series(1,27)n`;
        const [target] = await db`select id from courses where slug='bench-1'`;
        await db`insert into course_modules(course_id,title,published,sort_order)
         select ${target.id},'Part '||n,n<>3,n from generate_series(1,3)n`;
        await db`insert into lessons(module_id,title,slug,description,published,sort_order,duration_minutes)
         select m.id,'Lesson '||n,'bench-'||m.sort_order||'-'||n,'test',n<>2,n,7
         from course_modules m cross join generate_series(1,3)n where m.course_id=${target.id}`;
        await db`insert into enrollments(student_id,course_id,status) values(1,${target.id},'active')`;
        await db`insert into lesson_progress(student_id,lesson_id,completed) select 1,id,true from lessons where slug='bench-1-1'`;
        const content = await (await get("/api/content")).json();
        const card = content.courses.find((c) => c.slug === "bench-1");
        assert.equal(card.lessonCount, 4);
        assert.equal(card.totalDurationMinutes, 28);
        assert.ok(content.courses.some((c) => c.slug === "bench-27"));
        await db`update courses set description='تطبيقات عمليّة ABC' where slug='bench-27'`;
        const matched = await html("/courses?q="+encodeURIComponent("عمليّة abc"));
        assert.equal((matched.match(/class="course-card"/g) ?? []).length,1);
        assert.match(matched,/href="\/courses\/bench-27"/);
        const page1 = await html("/courses?q=Bench");
        const page2 = await html("/courses?q=Bench&page=2");
        assert.equal((page1.match(/class="course-card"/g) ?? []).length, 24);
        assert.equal((page2.match(/class="course-card"/g) ?? []).length, 3);
        assert.match(page2, /href="\/courses\/bench-27"/);
        const dashboard = await (
          await get("/dashboard", { headers: { cookie: student } })
        ).text();
        assert.match(dashboard, /href="\/learn\/bench-1\/lessons\/bench-1-3"/);
        assert.match(dashboard, /aria-valuenow="25"/);
        assert.doesNotMatch(dashboard, /href="\/learn\/bench-2"/);
        const picker = "/api/admin/courses?courseId=" + target.id;
        assert.equal(
          (await get(picker, { headers: { cookie: student } })).status,
          401,
        );
        const curriculum = await (
          await get(picker, { headers: { cookie: owner } })
        ).json();
        assert.equal(curriculum.courses.length, 1);
        assert.equal(curriculum.lessons.length, 9);
        assert.equal(
          (
            await get("/api/admin/courses?courseId=invalid", {
              headers: { cookie: owner },
            })
          ).status,
          400,
        );
      },
    );
  },
);
