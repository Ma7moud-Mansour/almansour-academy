import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import net from "node:net";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

test(
  "Campus workflows through the production HTTP server",
  { timeout: 180000 },
  async (t) => {
    const url = new URL(process.env.CAMPUS_TEST_DATABASE_URL ?? "");
    assert.ok(
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname),
      "Use a local disposable test server.",
    );
    const root = postgres(url.href, { max: 1 }),
      name = "campus_http_" + randomUUID().replaceAll("-", "");
    await root`create database ${root(name)}`;
    url.pathname = "/" + name;
    const db = postgres(url.href, { max: 2, onnotice: () => {} }),
      migration = postgres(url.href, { max: 1, onnotice: () => {} });
    let child;
    t.after(async () => {
      if (child && child.exitCode === null && child.signalCode === null) {
        const closed = once(child, "exit");
        child.kill();
        await closed;
      }
      await db.end();
      await root`drop database ${root(name)} with (force)`;
      await root.end();
    });
    try {
      await migrate(drizzle(migration), { migrationsFolder: "./drizzle-pg" });
    } finally {
      await migration.end();
    }
    const probe = net.createServer();
    probe.listen(0, "127.0.0.1");
    await once(probe, "listening");
    const port = probe.address().port;
    await new Promise((resolve) => probe.close(resolve));
    const origin = "http://127.0.0.1:" + port;
    const academySite = new URL(
      process.env.NEXT_PUBLIC_SITE_URL || "http://academy.example.test",
    );
    child = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "--hostname",
        "127.0.0.1",
        "--port",
        String(port),
      ],
      {
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
        env: {
          ...process.env,
          NODE_ENV: "production",
          DATABASE_URL: url.href,
          DATABASE_SSL: "disable",
          NEXT_PUBLIC_SITE_URL: academySite.origin,
          CAMPUS_PUBLIC_URL: "http://ambassadors.example.test",
          CAMPUS_PAYOUT_KEY: randomBytes(32).toString("base64"),
          RESEND_API_KEY: "",
          RESEND_FROM_EMAIL: "",
          TRUST_PROXY: "true",
        },
      },
    );
    child.stdout.resume();
    child.stderr.on("data", (v) => process.stderr.write(v));
    let ready = false;
    for (let i = 0; i < 100; i++) {
      try {
        ready = (await fetch(origin + "/api/health")).ok;
      } catch {}
      if (ready) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    assert.ok(ready, "Production server ready");
    await t.test(
      "the ambassador host serves the program and hands off account routes",
      async () => {
        const options = {
          headers: {
            "X-Forwarded-Host": "ambassadors.example.test",
            "X-Forwarded-Proto": "https",
          },
          redirect: "manual",
        };
        const home = await fetch(origin + "/?lang=en", options);
        assert.equal(home.status, 200);
        const html = await home.text();
        assert.ok(
          html.includes("Turn Your Campus Connections Into Opportunities"),
          "The subdomain should show the program homepage",
        );
        const canonical = html.match(
          /<link rel="canonical" href="([^"]+)"/,
        )?.[1];
        assert.equal(
          new URL(canonical).href,
          "http://ambassadors.example.test/",
        );
        const entry = await fetch(
          origin + "/ambassadors/apply?lang=en",
          options,
        );
        assert.equal(entry.status, 308);
        const destination = new URL(entry.headers.get("location"));
        assert.equal(destination.origin, academySite.origin);
        assert.equal(
          destination.pathname + destination.search,
          "/ambassadors/apply?lang=en",
        );
        const api = await fetch(origin + "/api/campus", {
          ...options,
          method: "POST",
        });
        assert.equal(api.status, 404);
      },
    );
    const sessions = {};
    for (const [index, role] of [
      "ambassador",
      "buyer",
      "admin",
      "instructor",
    ].entries()) {
      const token = randomBytes(32).toString("base64url"),
        hash = createHash("sha256").update(token).digest("base64url");
      const admin = index >= 2;
      const [user] = admin
        ? await db`insert into admins(full_name,email,role,password_hash,password_salt) values(${role},${role + "@example.test"},${role},'x','x') returning id`
        : await db`insert into students(full_name,email,phone,study_year,faculty,university,password_hash,password_salt) values(${role},${role + "@example.test"},${"0100000000" + index},1,'Engineering','Test campus','x','x') returning id`;
      if (admin)
        await db`insert into admin_sessions(admin_id,token_hash,expires_at) values(${user.id},${hash},now()+interval '1 hour')`;
      else
        await db`insert into student_sessions(student_id,token_hash,expires_at) values(${user.id},${hash},now()+interval '1 hour')`;
      sessions[role] = {
        cookie: (admin ? "admin_session" : "student_session") + "=" + token,
        id: user.id,
      };
    }
    const [c] =
      await db`insert into courses(title,slug,description,published,status,price_piasters) values('Algorithms','algorithms','Campus QA',true,'published',60000) returning id`;
    async function api(role, body, status = 200, admin = false) {
      const res = await fetch(
        origin + (admin ? "/api/admin/campus" : "/api/campus"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: sessions[role]?.cookie ?? "",
          },
          body: JSON.stringify(body),
        },
      );
      const data = await res.json();
      assert.equal(res.status, status, JSON.stringify(data));
      return data;
    }
    const manager = (action, body) =>
      api("admin", { action, reason: "QA reconciliation", ...body }, 200, true);
    let code, order;
    await t.test(
      "role checks, enrollment, application approval and server-priced checkout",
      async () => {
        await api("", { action: "order" }, 401);
        await api("buyer", { action: "policy" }, 401, true);
        await api("instructor", { action: "policy" }, 403, true);
        await api(
          "buyer",
          {
            action: "withdraw",
            amount: 9999,
            method: "vodafone",
            destination: "01012345678",
            key: randomUUID(),
            confirm: "yes",
            studentId: sessions.ambassador.id,
          },
          400,
        );
        await manager("semester", {
          name: "QA semester",
          start: "2020-01-01",
          end: "2099-01-01",
          active: "yes",
          silver: 10,
          gold: 25,
          diamond: 50,
          rate0: 10,
          rate1: 15,
          rate2: 20,
          rate3: 25,
        });
        await manager("policy", {
          price: 600,
          discount: 15,
          days: 30,
          hold: 0,
          minimum: 20,
          schedule: 14,
          threshold: 1,
        });
        await api("ambassador", {
          action: "apply",
          terms: "yes",
          channels: "Campus group",
          motivation: "Help students",
          whatsapp: "01012345678",
        });
        await manager("review", {
          id: sessions.ambassador.id,
          status: "approved",
        });
        await manager("reward", {
          title: "Semester distinction",
          threshold: 1,
          bonus: 10,
          promote: "yes",
          active: "yes",
        });
        const [p] = await db`select code from campus_profiles`;
        code = p.code;
        const capture = await fetch(origin + "/?ref=" + code, {
          redirect: "manual",
        });
        assert.equal(capture.status, 307);
        const click = await fetch(
          new URL(capture.headers.get("location"), origin),
          { redirect: "manual" },
        );
        assert.equal(click.status, 303);
        assert.match(click.headers.get("set-cookie"), /campus_click=/);
        sessions.buyer.cookie +=
          "; " + click.headers.get("set-cookie").split(";")[0];
        const q = await api("buyer", {
          action: "quote",
          course: c.id,
          code,
          price: 1,
          discount: 100,
        });
        assert.equal(q.due, 51000);
        await api(
          "buyer",
          { action: "order", course: c.id, code, expected: 1 },
          400,
        );
        ({ order } = await api("buyer", {
          action: "order",
          course: c.id,
          code,
          expected: q.due,
        }));
        const [tracked] =
          await db`select promo_code,click_id from campus_orders where id=${order}`;
        assert.equal(tracked.promo_code, code);
        assert.ok(tracked.click_id);
        await manager("confirm", {
          id: order,
          amount: "510",
          reference: "QA-RECEIPT",
        });
        await manager("confirm", {
          id: order,
          amount: "510",
          reference: "QA-RECEIPT",
        });
        const learn = await fetch(origin + "/learn/algorithms", {
          headers: { Cookie: sessions.buyer.cookie },
        });
        assert.equal(learn.status, 200);
        assert.match(await learn.text(), /Algorithms/);
      },
    );
    await t.test(
      "withdrawal, masked history, settlement, certificate, refund and scoped exports",
      async () => {
        const { withdrawal } = await api("ambassador", {
          action: "withdraw",
          amount: 51,
          method: "vodafone",
          destination: "01012345678",
          confirm: "yes",
          key: randomUUID(),
        });
        await api("buyer", { action: "cancel", id: withdrawal }, 400);
        for (const status of ["approved", "processing", "paid"])
          await manager("withdrawal", {
            id: withdrawal,
            status,
            reference: "QA-PAYOUT",
            proof: "QA receipt on file",
          });
        await manager("certificate", {
          id: sessions.ambassador.id,
          semester: 1,
        });
        const [cert] = await db`select id from campus_certificates`;
        assert.equal(
          (await fetch(origin + "/ambassadors/verify/" + cert.id)).status,
          200,
        );
        const report = await fetch(origin + "/api/campus/report", {
          headers: { Cookie: sessions.ambassador.cookie },
        });
        const text = await report.text();
        assert.equal(report.status, 200);
        assert.match(report.headers.get("cache-control"), /private.*no-store/);
        assert.equal(report.headers.get("referrer-policy"), "no-referrer");
        assert.equal(report.headers.get("x-content-type-options"), "nosniff");
        assert.match(text, /Algorithms/);
        assert.doesNotMatch(text, /buyer@example|0100000000/);
        // The first report above consumed one of this ambassador's 20 slots.
        const ledger = (role, scope = "") =>
          fetch(origin + "/api/campus/report?type=ledger" + scope, {
            headers: { Cookie: sessions[role].cookie },
          });
        for (let i = 1; i < 20; i++) {
          const allowed = await ledger("ambassador");
          assert.equal(allowed.status, 200);
          await allowed.text();
        }
        const throttled = await ledger("ambassador");
        assert.equal(throttled.status, 429);
        assert.ok(Number(throttled.headers.get("Retry-After")) > 0);
        const staffReport = await ledger("admin", "&scope=admin");
        assert.equal(staffReport.status, 200);
        await staffReport.text();
        assert.equal(
          (
            await fetch(origin + "/api/campus/report?scope=admin", {
              headers: { Cookie: sessions.buyer.cookie },
            })
          ).status,
          401,
        );
        assert.equal(
          (
            await fetch(origin + "/api/campus/report", {
              headers: { Cookie: sessions.buyer.cookie },
            })
          ).status,
          403,
        );
        await manager("refund", {
          id: order,
          amount: "255",
          reference: "QA-REFUND",
        });
        const [w] =
          await db`select sum(available)::int available,sum(withdrawn)::int withdrawn from campus_ledger`;
        assert.equal(w.available, -2550);
        assert.equal(w.withdrawn, 5100);
      },
    );
    await t.test("portal and admin modules render with live data", async () => {
      await manager("university", {
        name: "Test campus",
        faculties: "Engineering, Arts",
      });
      const [award] = await db`select id from campus_awards where bonus=1000`;
      await manager("fulfill", { id: award.id });
      await api(
        "admin",
        { action: "fulfill", id: award.id, reason: "Retry" },
        400,
        true,
      );
      assert.equal(
        (
          await db`select count(*)::int n from campus_ledger where kind='bonus'`
        )[0].n,
        1,
      );
      const sharp = (await import("sharp")).default;
      const img = await sharp({
        create: { width: 8, height: 8, channels: 3, background: "#082759" },
      })
        .png()
        .toBuffer();
      await manager("asset", {
        title: "Campus poster",
        category: "poster",
        body: "Use {code}",
        published: "yes",
        image: img.toString("base64"),
      });
      const [asset] =
        await db`select * from campus_assets where title='Campus poster'`;
      assert.equal(
        (
          await fetch(origin + asset.url, {
            headers: { Cookie: sessions.buyer.cookie },
          })
        ).status,
        404,
      );
      assert.equal(
        (
          await fetch(origin + asset.url, {
            headers: { Cookie: sessions.ambassador.cookie },
          })
        ).headers.get("content-type"),
        "image/webp",
      );
      for (const [role, path, tabs] of [
        [
          "ambassador",
          "/ambassador/dashboard",
          [
            "overview",
            "referrals",
            "sales",
            "earnings",
            "withdrawals",
            "kit",
            "board",
            "awards",
            "notifications",
            "profile",
            "help",
          ],
        ],
        [
          "admin",
          "/control/ambassadors",
          ["overview", "people", "orders", "wallet", "policy", "resources"],
        ],
      ]) {
        for (const tab of tabs) {
          const res = await fetch(origin + path + "?lang=en&tab=" + tab, {
            headers: { Cookie: sessions[role].cookie },
          });
          const html = await res.text();
          assert.equal(res.status, 200, tab);
          if (tab === "wallet") {
            assert.match(res.headers.get("cache-control"), /no-store/);
            assert.equal(res.headers.get("referrer-policy"), "no-referrer");
          }
          assert.ok(html.includes("campus-tabs"), tab);
          if (tab === "policy") assert.match(html, /value="2020-01-01"/);
          assert.doesNotMatch(
            html,
            /NEXT_HTTP_ERROR_FALLBACK;500|حصل خطأ غير متوقع<\/h1>/,
            tab,
          );
        }
      }
    });
    if (process.env.CAMPUS_BROWSER_PATH)
      await t.test(
        "responsive bilingual UI, calculator, keyboard and accessibility",
        async () => {
          const { chromium } = await import("playwright-core");
          const browser = await chromium.launch({
            executablePath: process.env.CAMPUS_BROWSER_PATH,
            headless: true,
          });
          try {
            const context = await browser.newContext({
              viewport: { width: 390, height: 844 },
            });
            await context.addInitScript({
              path: "node_modules/axe-core/axe.min.js",
            });
            const page = await context.newPage();
            async function checkAccessibility() {
              const issues = await page.evaluate(async () =>
                (
                  await window.axe.run(document.querySelector(".campus"), {
                    runOnly: ["wcag2a", "wcag2aa", "wcag21aa"],
                  })
                ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
              );
              assert.deepEqual(issues, []);
            }
            for (const lang of ["ar", "en"]) {
              await page.goto(origin + "/ambassadors?lang=" + lang);
              await page.locator(".campus").waitFor();
              assert.equal(await page.getByRole("main").count(), 1);
              assert.equal(
                await page.locator(".campus").getAttribute("dir"),
                lang === "en" ? "ltr" : "rtl",
              );
              assert.ok(
                await page.evaluate(
                  () =>
                    document.documentElement.scrollWidth <= window.innerWidth,
                ),
              );
              await checkAccessibility();
              await page.keyboard.press("Tab");
              assert.ok(
                await page.evaluate(
                  () => document.activeElement?.tagName === "A",
                ),
              );
            }
            for (const lang of ["ar", "en"]) {
              await page.setViewportSize({ width: 360, height: 800 });
              await page.goto(origin + "/ambassadors?lang=" + lang);
              const toggle = page.locator(".campus-toggle"),
                dialog = page.getByRole("dialog");
              assert.equal(
                await page.locator(".campus-head nav:visible").count(),
                0,
              );
              await toggle.click();
              await dialog.waitFor();
              assert.equal(await dialog.getByRole("link").count(), 5);
              await checkAccessibility();
              await page.keyboard.press("Escape");
              await dialog.waitFor({ state: "hidden" });
              await toggle.click();
              await page.mouse.click(lang === "ar" ? 355 : 5, 300);
              await dialog.waitFor({ state: "hidden" });
              await toggle.click();
              await page.setViewportSize({ width: 1366, height: 800 });
              await dialog.waitFor({ state: "hidden" });
              assert.ok(await page.locator(".campus-desktop").isVisible());
            }
            await page.getByLabel("Successful sales").fill("10");
            assert.match(await page.locator("output").innerText(), /535.50/);
            const [cookieName, cookieValue] =
              sessions.ambassador.cookie.split("=");
            await context.addCookies([
              { name: cookieName, value: cookieValue, url: origin },
            ]);
            await page.goto(origin + "/ambassador/dashboard?lang=en");
            await page
              .getByText("Balance and conversion details", { exact: true })
              .click();
            await page.getByText("Click conversion", { exact: true }).waitFor();
            await checkAccessibility();
            assert.match(
              await page.locator("details .campus-metrics").innerText(),
              /100.0%/,
            );
            for (const width of [360, 768, 1366]) {
              await page.setViewportSize({ width, height: 900 });
              assert.ok(
                await page.evaluate(
                  () => document.documentElement.scrollWidth <= innerWidth,
                ),
                "Dashboard overflow at " + width,
              );
            }
            await page.getByRole("link", { name: "Referrals & codes" }).click();
            await page
              .getByRole("heading", { name: "Share your referral" })
              .waitFor();
            assert.ok(await page.getByText(code, { exact: true }).count());
            await page.setViewportSize({ width: 360, height: 840 });
            await page.locator(".campus-tabs summary").click();
            await page
              .getByRole("link", { name: "Withdrawals", exact: true })
              .click();
            await page
              .getByRole("heading", { name: "Withdrawals", exact: true })
              .waitFor();
            await checkAccessibility();
            assert.equal(
              (await context.request.get(origin + "/api/campus/qr")).headers()[
                "content-type"
              ],
              "image/png",
            );
            const buyerToken = sessions.buyer.cookie
              .split(";")[0]
              .split("=")[1];
            await context.addCookies([
              { name: "student_session", value: buyerToken, url: origin },
            ]);
            await page.setViewportSize({ width: 390, height: 844 });
            await db`insert into courses(title,slug,description,published,status,price_piasters) values('Networks','networks','QA',true,'published',60000)`;
            await page.goto(origin + "/courses/networks/checkout?lang=en");
            await page.getByLabel("Promo code (optional)").fill(code);
            await page.getByRole("button", { name: "Check price" }).click();
            const submit = page.getByRole("button", {
              name: "Create payment order",
            });
            await submit.waitFor();
            await checkAccessibility();
            assert.match(
              await page.locator(".campus-metrics").innerText(),
              /510/,
            );
            await submit.click();
            await page
              .getByRole("link", { name: "Arrange payment on WhatsApp" })
              .waitFor();

            const [direct] =
              await db`insert into courses(title,slug,description,published,status,price_piasters) values('Direct','direct-sale','QA',true,'published',35000) returning id`;
            await page.goto(origin + "/courses/direct-sale");
            await page
              .getByRole("button", { name: "إنشاء طلب السداد" })
              .click();
            const contact = page.getByRole("link", {
              name: "تنسيق السداد عبر واتساب",
            });
            await contact.waitFor();
            const [directOrder] =
              await db`select id,due from campus_orders where course_id=${direct.id}`;
            assert.equal(directOrder.due, 35000);
            const message = new URL(
              await contact.getAttribute("href"),
            ).searchParams.get("text");
            assert.ok(
              message.includes("#" + directOrder.id) &&
                message.includes("350.00"),
            );
            const [inlineCourse] =
              await db`insert into courses(title,slug,description,published,status,price_piasters)
              values('Data Structures','data-structures','QA',true,'published',60000) returning id`;
            const detailsPath = "/courses/data-structures";
            const guest = await browser.newPage();
            await guest.goto(origin + detailsPath);
            const signIn = guest.getByRole("link", {
              name: "سجّل الدخول لاستخدام كود خصم",
            });
            assert.equal(
              new URL(
                await signIn.getAttribute("href"),
                origin,
              ).searchParams.get("next"),
              detailsPath,
            );
            await guest.close();

            await page.goto(origin + detailsPath);
            await page
              .getByRole("button", { name: "إنشاء طلب السداد" })
              .waitFor();
            assert.equal(
              await page
                .locator(".course-enroll-card a[href*='wa.me']")
                .count(),
              0,
            );
            const promo = page.getByLabel("كود خصم (اختياري)");
            const applyCode = page.getByRole("button", { name: "تطبيق الكود" });
            const createOrder = page.getByRole("button", {
              name: "إنشاء طلب السداد",
            });
            await promo.fill("INVALID");
            await applyCode.click();
            await page.getByText("هذا الكود غير متاح لهذا الاشتراك.").waitFor();
            assert.equal(await createOrder.count(), 0);
            await promo.fill(code);
            await applyCode.click();
            await createOrder.waitFor();
            assert.equal(
              await page
                .getByRole("link", { name: "اطلب الاشتراك عبر واتساب" })
                .count(),
              0,
            );
            assert.match(
              await page.locator(".course-enroll-card").innerText(),
              /٥١٠/,
            );
            assert.equal(new URL(page.url()).pathname, detailsPath);
            assert.ok(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            );
            await createOrder.click();
            const whatsapp = page.getByRole("link", {
              name: "تنسيق السداد عبر واتساب",
            });
            await whatsapp.waitFor();
            const [inlineOrder] =
              await db`select id,due,promo_code from campus_orders where course_id=${inlineCourse.id}`;
            assert.equal(inlineOrder.due, 51000);
            assert.equal(inlineOrder.promo_code, code);
            assert.match(
              new URL(await whatsapp.getAttribute("href")).searchParams.get(
                "text",
              ),
              new RegExp("#" + inlineOrder.id),
            );

            await page.goto(origin + "/learn/data-structures");
            await whatsapp.waitFor();
            assert.equal(await promo.inputValue(), code);
            await manager("confirm", {
              id: inlineOrder.id,
              amount: "510",
              reference: "QA-INLINE",
            });
            await page.goto(origin + detailsPath);
            const resume = page.getByRole("link", {
              name: "متابعة الكورس",
              exact: true,
            });
            await resume.waitFor();
            assert.equal(
              await resume.getAttribute("href"),
              "/learn/data-structures",
            );
            assert.equal(await promo.count(), 0);
            const invite = await manager("invite", {
              email: "buyer@example.test",
            });
            await page.goto(origin + invite.message + "&lang=en");
            await page.getByRole("checkbox").check();
            await checkAccessibility();
            await page
              .getByRole("button", { name: "Accept invitation" })
              .click();
            await page
              .getByRole("heading", { name: "Ambassador workspace" })
              .waitFor();
          } finally {
            await browser.close();
          }
        },
      );
  },
);
