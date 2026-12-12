import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID, createHash, createHmac } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import net from "node:net";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

test(
  "Ambassador Recruitment Platform end-to-end HTTP & PostgreSQL workflows",
  { timeout: 180000 },
  async (t) => {
    const url = new URL(process.env.CAMPUS_TEST_DATABASE_URL ?? "");
    assert.ok(
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname),
      "Set CAMPUS_TEST_DATABASE_URL to a local disposable PostgreSQL instance.",
    );

    const root = postgres(url.href, { max: 1 });
    const dbName = "recruit_http_" + randomUUID().replaceAll("-", "");
    await root`create database ${root(dbName)}`;
    url.pathname = "/" + dbName;

    const db = postgres(url.href, { max: 2, onnotice: () => {} });
    const migrationClient = postgres(url.href, { max: 1, onnotice: () => {} });

    let child;
    t.after(async () => {
      if (child && child.exitCode === null && child.signalCode === null) {
        const closed = once(child, "exit");
        child.kill();
        await closed;
      }
      await db.end();
      await root`drop database ${root(dbName)} with (force)`;
      await root.end();
    });

    try {
      await migrate(drizzle(migrationClient), {
        migrationsFolder: "./drizzle-pg",
      });
    } finally {
      await migrationClient.end();
    }

    const probe = net.createServer();
    probe.listen(0, "127.0.0.1");
    await once(probe, "listening");
    const port = probe.address().port;
    await new Promise((resolve) => probe.close(resolve));

    const origin = "http://127.0.0.1:" + port;
    const academyOrigin = "http://elmansour.example.test";
    const recruitHost = "ambassadorsform.example.test";
    const superAdminEmail = "owner@elmansour.test";
    const superAdminSecret = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";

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
          NEXT_PUBLIC_SITE_URL: academyOrigin,
          RECRUITMENT_PUBLIC_URL: `http://${recruitHost}`,
          CAMPUS_PAYOUT_KEY: randomBytes(32).toString("base64"),
          ADMIN_TOTP_KEYS: JSON.stringify({
            [superAdminEmail]: superAdminSecret,
          }),
          RESEND_API_KEY: "",
          RESEND_FROM_EMAIL: "",
          TRUST_PROXY: "true",
        },
      },
    );
    child.stdout.resume();
    child.stderr.on("data", (chunk) => process.stderr.write(chunk));

    let ready = false;
    for (let i = 0; i < 100; i += 1) {
      try {
        ready = (await fetch(origin + "/api/health")).ok;
      } catch {}
      if (ready) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    assert.ok(ready, "Production Next.js server should become ready");

    // Seed verified student, admin, super_admin, instructor, and a course
    async function createSession(kind, email, role = "admin") {
      const token = randomBytes(32).toString("base64url");
      const hash = createHash("sha256").update(token).digest("base64url");
      if (kind === "admin") {
        const [u] = await db`
          insert into admins(full_name, email, role, password_hash, password_salt, active)
          values (${role + " User"}, ${email}, ${role}, 'x', 'x', true)
          returning id
        `;
        await db`
          insert into admin_sessions(admin_id, token_hash, expires_at)
          values (${u.id}, ${hash}, now() + interval '2 hours')
        `;
        return { id: u.id, cookie: `admin_session=${token}` };
      }
      const [u] = await db`
        insert into students(full_name, email, phone, study_year, faculty, university, password_hash, password_salt, active, email_verified_at)
        values ('Existing Student', ${email}, '01099887766', 3, 'Engineering', 'جامعة القاهرة', 'x', 'x', true, now())
        returning id
      `;
      await db`
        insert into student_sessions(student_id, token_hash, expires_at)
        values (${u.id}, ${hash}, now() + interval '2 hours')
      `;
      return { id: u.id, cookie: `student_session=${token}` };
    }

    const existingStudent = await createSession(
      "student",
      "existing@student.edu.eg",
    );
    const staffAdmin = await createSession(
      "admin",
      "staff@elmansour.test",
      "admin",
    );
    const instructorAdmin = await createSession(
      "admin",
      "inst@elmansour.test",
      "instructor",
    );

    // Authenticate real Super Admin with valid TOTP proof cookie
    const superAdminBase = await createSession(
      "admin",
      superAdminEmail,
      "super_admin",
    );
    const superAdminToken = superAdminBase.cookie.split("=")[1];
    const secretBits = Array.from(superAdminSecret, (c) =>
      "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
        .indexOf(c)
        .toString(2)
        .padStart(5, "0"),
    ).join("");
    const secretBuf = Buffer.from(
      secretBits.match(/.{8}/g).map((n) => parseInt(n, 2)),
    );
    const factorProof = createHmac("sha256", secretBuf)
      .update("admin-session:" + superAdminToken)
      .digest("hex");
    const superAdminCookie = `${superAdminBase.cookie}; admin_factor=${factorProof}`;

    const [course] = await db`
      insert into courses(title, slug, description, published, status, price_piasters)
      values ('Algorithms Bootcamp', 'algorithms-bootcamp', 'Test course', true, 'published', 60000)
      returning id
    `;
    assert.ok(course.id);

    const recruitHeaders = {
      "X-Forwarded-Host": recruitHost,
      "X-Forwarded-Proto": "https",
    };

    await t.test(
      "subdomain serves Arabic RTL default, English LTR, and redirects non-recruitment paths",
      async () => {
        const arHome = await fetch(origin + "/", { headers: recruitHeaders });
        assert.equal(arHome.status, 200);
        const arHtml = await arHome.text();
        assert.match(arHtml, /dir="rtl"/);
        assert.match(arHtml, /كن سفيرًا لأكاديمية المنصور/);

        const enHome = await fetch(origin + "/?lang=en", {
          headers: recruitHeaders,
        });
        assert.equal(enHome.status, 200);
        const enHtml = await enHome.text();
        assert.match(enHtml, /dir="ltr"/);
        assert.match(enHtml, /Become an El Mansour Campus Ambassador\./);

        const redirectRes = await fetch(origin + "/courses", {
          headers: recruitHeaders,
          redirect: "manual",
        });
        assert.equal(redirectRes.status, 308);
        assert.equal(
          redirectRes.headers.get("location"),
          academyOrigin + "/courses",
        );

        const uniRes = await fetch(origin + "/api/recruitment/universities", {
          headers: recruitHeaders,
        });
        assert.equal(uniRes.status, 200);
        const uniJson = await uniRes.json();
        assert.ok(uniJson.universities.length >= 20);
      },
    );

    await t.test("short routes and activation handoff", async () => {
      for (const path of ["/apply", "/status"]) {
        const page = await fetch(origin + path, { headers: recruitHeaders });
        assert.equal(page.status, 200);
        assert.match(await page.text(), /recruit-form-shell/);
      }
      const res = await fetch(origin + "/activate?token=sample&lang=en", {
        headers: recruitHeaders,
        redirect: "manual",
      });
      assert.equal(res.status, 307);
      assert.equal(
        res.headers.get("location"),
        academyOrigin + "/ambassadors/recruit/activate?token=sample&lang=en",
      );
    });

    await t.test(
      "mobile drawer and desktop navigation in both languages",
      async () => {
        const { chromium } = await import("playwright-core");
        const browser = await chromium.launch({
          executablePath: process.env.CAMPUS_BROWSER_PATH,
        });
        try {
          const page = await browser.newPage();
          page.setDefaultTimeout(4000);
          for (const width of [375, 1366]) {
            await page.setViewportSize({ width, height: 820 });
            for (const path of [
              "",
              "/apply",
              "/status",
              "?lang=en",
              "/apply?lang=en",
              "/status?lang=en",
            ]) {
              await page.goto(origin + "/ambassadors/recruit" + path);
              await page.locator(".recruit-header").waitFor();
              const toggle = page.locator(".campus-toggle");
              assert.equal(await toggle.isVisible(), width === 375, path);
              assert.equal(
                await page.locator(".campus-desktop").isVisible(),
                width !== 375,
                path,
              );
              assert.ok(
                await page.evaluate(
                  () => document.documentElement.scrollWidth <= innerWidth,
                ),
                path + " overflow",
              );
              if (width === 375) {
                await toggle.click();
                await page.locator("dialog.campus-drawer[open]").waitFor();
                await page.keyboard.press("Escape");
                await page
                  .locator("dialog.campus-drawer")
                  .waitFor({ state: "hidden" });
              }
            }
          }
        } finally {
          await browser.close();
        }
      },
    );

    let app1Id;
    let app1Token;
    let app1Ref;

    await t.test(
      "application submission, duplicate prevention, idempotency, and secure status check",
      async () => {
        const idempotencyKey = randomUUID();
        const payload = {
          idempotencyKey,
          locale: "en",
          fullName: "Mona Hassan",
          email: "mona.hassan@campus.edu.eg",
          whatsapp: "01122334455",
          universityName: "جامعة المنصورة",
          isOtherUniversity: false,
          faculty: "الحاسبات والمعلومات",
          academicYear: "year_3",
          isGroupAdmin: true,
          groupName: "Mansoura CS 2027",
          groupPlatform: "telegram",
          groupMemberCount: 350,
          inStudentActivity: false,
          estimatedReach: "301_500",
          marketingChannels: ["whatsapp", "telegram", "facebook"],
          hasExperience: true,
          experienceSummary:
            "Managed marketing for annual university hackathon.",
          socialLinks: ["https://facebook.com/mansouracs"],
          weeklyAvailability: "5_7h",
          answers: {
            why_ambassador:
              "I want to connect computer science students at Mansoura University with structured coding courses.",
            promote_programming_course:
              "Host a short live demo inside our CS Telegram group and answer peer questions honestly.",
            handle_price_objection:
              "Break down the practical projects, feedback, and skill ROI compared to unstructured tutorials.",
            needed_subjects:
              "Data structures, algorithms, and backend engineering.",
          },
          agreements: {
            accurateInformation: true,
            noGuaranteedAcceptance: true,
            professionalRepresentation: true,
            noSpamOrMisleadingClaims: true,
            noUnauthorizedPricing: true,
            privacyProcessingConsent: true,
            commercialTermsCommunicated: true,
          },
        };

        const submitRes = await fetch(origin + "/api/recruitment/apply", {
          method: "POST",
          headers: {
            ...recruitHeaders,
            "Content-Type": "application/json",
            Origin: `http://${recruitHost}`,
          },
          body: JSON.stringify(payload),
        });
        const submitJson = await submitRes.json();
        assert.equal(submitRes.status, 201, JSON.stringify(submitJson));
        assert.ok(submitJson.referenceCode.startsWith("EMA-"));
        assert.ok(submitJson.statusToken);
        app1Token = submitJson.statusToken;
        app1Ref = submitJson.referenceCode;

        // Idempotent retry returns same reference without creating a duplicate
        const retryRes = await fetch(origin + "/api/recruitment/apply", {
          method: "POST",
          headers: {
            ...recruitHeaders,
            "Content-Type": "application/json",
            Origin: `http://${recruitHost}`,
          },
          body: JSON.stringify(payload),
        });
        const retryJson = await retryRes.json();
        assert.equal(retryRes.status, 201);
        assert.equal(retryJson.referenceCode, app1Ref);

        // Duplicate with different idempotencyKey fails with 409
        const dupRes = await fetch(origin + "/api/recruitment/apply", {
          method: "POST",
          headers: {
            ...recruitHeaders,
            "Content-Type": "application/json",
            Origin: `http://${recruitHost}`,
          },
          body: JSON.stringify({ ...payload, idempotencyKey: randomUUID() }),
        });
        assert.equal(dupRes.status, 409);

        // Predictable reference code alone cannot retrieve status
        const badStatusRes = await fetch(origin + "/api/recruitment/status", {
          method: "POST",
          headers: {
            ...recruitHeaders,
            "Content-Type": "application/json",
            Origin: `http://${recruitHost}`,
          },
          body: JSON.stringify({ token: app1Ref }),
        });
        assert.equal(badStatusRes.status, 404);

        // Valid secret token returns status
        const okStatusRes = await fetch(origin + "/api/recruitment/status", {
          method: "POST",
          headers: {
            ...recruitHeaders,
            "Content-Type": "application/json",
            Origin: `http://${recruitHost}`,
          },
          body: JSON.stringify({ token: app1Token }),
        });
        const okStatusJson = await okStatusRes.json();
        assert.equal(okStatusRes.status, 200);
        assert.equal(okStatusJson.application.referenceCode, app1Ref);
        assert.equal(okStatusJson.application.status, "SUBMITTED");

        const [row] =
          await db`select id from ambassador_applications where reference_code = ${app1Ref}`;
        app1Id = row.id;
      },
    );

    await t.test(
      "RBAC, admin evaluation, internal note isolation, and status transitions",
      async () => {
        // Unauthenticated -> 401
        assert.equal(
          (await fetch(origin + "/api/admin/recruitment/applications")).status,
          401,
        );
        // Student -> 401
        assert.equal(
          (
            await fetch(origin + "/api/admin/recruitment/applications", {
              headers: { Cookie: existingStudent.cookie },
            })
          ).status,
          401,
        );
        // Instructor -> 403
        assert.equal(
          (
            await fetch(origin + "/api/admin/recruitment/applications", {
              headers: { Cookie: instructorAdmin.cookie },
            })
          ).status,
          403,
        );

        // Staff admin can list & filter
        const listRes = await fetch(
          origin +
            "/api/admin/recruitment/applications?search=Mona&includeOverview=true",
          { headers: { Cookie: staffAdmin.cookie } },
        );
        const listJson = await listRes.json();
        assert.equal(listRes.status, 200);
        assert.equal(listJson.items.length, 1);
        assert.equal(listJson.overview.counts.total, 1);

        // Staff admin adds an internal note -> NEVER exposed in public status endpoint!
        const noteRes = await fetch(
          origin + `/api/admin/recruitment/applications/${app1Id}/notes`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Cookie: staffAdmin.cookie,
            },
            body: JSON.stringify({ note: "TOP-SECRET-INTERNAL-NOTE" }),
          },
        );
        assert.equal(noteRes.status, 201);

        const statusAfterNote = await (
          await fetch(origin + "/api/recruitment/status", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: app1Token }),
          })
        ).text();
        assert.doesNotMatch(statusAfterNote, /TOP-SECRET-INTERNAL-NOTE/);

        // Staff admin saves manual evaluation
        const evalRes = await fetch(
          origin + `/api/admin/recruitment/applications/${app1Id}/evaluation`,
          {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              Cookie: staffAdmin.cookie,
            },
            body: JSON.stringify({
              reachScore: 26,
              marketingScore: 27,
              availabilityScore: 17,
              motivationScore: 9,
              experienceScore: 8,
            }),
          },
        );
        const evalJson = await evalRes.json();
        assert.equal(evalRes.status, 200);
        assert.equal(evalJson.evaluation.totalScore, 87);
        assert.equal(evalJson.evaluation.classification, "STRONG_CANDIDATE");

        // Invalid transition SUBMITTED -> ACCEPTED via status route blocked
        const invalidTrans = await fetch(
          origin + `/api/admin/recruitment/applications/${app1Id}/status`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Cookie: staffAdmin.cookie,
            },
            body: JSON.stringify({ status: "ACCEPTED" }),
          },
        );
        assert.equal(invalidTrans.status, 400);

        // Valid transition SUBMITTED -> UNDER_REVIEW -> SHORTLISTED
        const reviewRes = await fetch(
          origin + `/api/admin/recruitment/applications/${app1Id}/status`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Cookie: staffAdmin.cookie,
            },
            body: JSON.stringify({
              status: "UNDER_REVIEW",
              reason: "Started review",
            }),
          },
        );
        assert.equal(reviewRes.status, 200);

        const shortlistRes = await fetch(
          origin + `/api/admin/recruitment/applications/${app1Id}/status`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Cookie: staffAdmin.cookie,
            },
            body: JSON.stringify({
              status: "SHORTLISTED",
              reason: "Strong fit",
            }),
          },
        );
        assert.equal(shortlistRes.status, 200);

        // Staff admin (non-super_admin) cannot execute Super Admin acceptance/provisioning -> 403
        const forbiddenAccept = await fetch(
          origin + `/api/admin/recruitment/applications/${app1Id}/accept`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Cookie: staffAdmin.cookie,
            },
            body: JSON.stringify({ promoCode: "MONA2026" }),
          },
        );
        assert.equal(forbiddenAccept.status, 403);

        // CSV export works for authorized admin
        const csvRes = await fetch(
          origin + "/api/admin/recruitment/export?search=Mona",
          {
            headers: { Cookie: staffAdmin.cookie },
          },
        );
        assert.equal(csvRes.status, 200);
        assert.match(csvRes.headers.get("cache-control"), /private.*no-store/);
        assert.equal(csvRes.headers.get("referrer-policy"), "no-referrer");
        const [entry] =
          await db`select metadata from audit_logs where action='recruitment_csv_export' order by id desc limit 1`;
        assert.deepEqual(entry.metadata, { appliedFilters: ["search"] });
        const csvText = await csvRes.text();
        assert.match(csvText, /Mona Hassan/);
        assert.match(csvText, /SHORTLISTED/);
      },
    );

    await t.test(
      "Super Admin idempotent acceptance, activation invitation, existing account linking, and promo uniqueness",
      async () => {
        // Accept applicant #1 (no existing student account -> issues one-time activation invitation)
        const acceptRes = await fetch(
          origin + `/api/admin/recruitment/applications/${app1Id}/accept`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Cookie: superAdminCookie,
            },
            body: JSON.stringify({
              promoCode: "MONA2026",
              commissionRatePercent: "15",
              discountPercent: "10",
              eligibleCourseIds: [course.id],
              reason: "Approved as founding campus ambassador",
            }),
          },
        );
        const acceptJson = await acceptRes.json();
        assert.equal(acceptRes.status, 200, JSON.stringify(acceptJson));
        assert.equal(acceptJson.result.alreadyProvisioned, false);
        assert.equal(
          acceptJson.result.provisioningMode,
          "activation_invitation",
        );
        assert.equal(acceptJson.result.promoCode, "MONA2026");
        assert.ok(acceptJson.result.activationToken);

        // Repeated acceptance request is 100% idempotent
        const repeatRes = await fetch(
          origin + `/api/admin/recruitment/applications/${app1Id}/accept`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Cookie: superAdminCookie,
            },
            body: JSON.stringify({ promoCode: "MONA2026" }),
          },
        );
        const repeatJson = await repeatRes.json();
        assert.equal(repeatRes.status, 200);
        assert.equal(repeatJson.result.alreadyProvisioned, true);
        assert.equal(repeatJson.result.promoCode, "MONA2026");

        // Complete activation for applicant #1
        const activateRes = await fetch(origin + "/api/recruitment/activate", {
          method: "POST",
          headers: {
            ...recruitHeaders,
            "Content-Type": "application/json",
            Origin: `http://${recruitHost}`,
          },
          body: JSON.stringify({
            token: acceptJson.result.activationToken,
            password: "StrongPassword123!",
          }),
        });
        const activateJson = await activateRes.json();
        assert.equal(activateRes.status, 200, JSON.stringify(activateJson));
        assert.equal(activateJson.promoCode, "MONA2026");
        assert.match(
          activateRes.headers.get("set-cookie") ?? "",
          /student_session=/,
        );

        // Re-using the same activation token fails with 409
        const reuseActivate = await fetch(
          origin + "/api/recruitment/activate",
          {
            method: "POST",
            headers: {
              ...recruitHeaders,
              "Content-Type": "application/json",
              Origin: `http://${recruitHost}`,
            },
            body: JSON.stringify({
              token: acceptJson.result.activationToken,
              password: "AnotherPassword123!",
            }),
          },
        );
        assert.equal(reuseActivate.status, 409);

        // Submit applicant #2 using the existing verified student email
        const app2Res = await fetch(origin + "/api/recruitment/apply", {
          method: "POST",
          headers: {
            ...recruitHeaders,
            "Content-Type": "application/json",
            Origin: `http://${recruitHost}`,
          },
          body: JSON.stringify({
            locale: "ar",
            fullName: "Existing Student",
            email: "existing@student.edu.eg",
            whatsapp: "01099887766",
            universityName: "جامعة القاهرة",
            isOtherUniversity: false,
            faculty: "الهندسة",
            academicYear: "year_3",
            isGroupAdmin: false,
            inStudentActivity: false,
            estimatedReach: "101_300",
            marketingChannels: ["whatsapp"],
            hasExperience: false,
            socialLinks: [],
            weeklyAvailability: "2_4h",
            answers: {
              why_ambassador:
                "أرغب في مساعدة زملائي في كلية الهندسة للوصول لكورسات عملية مفيدة.",
              promote_programming_course:
                "سأشارك تجربة الكورس العملية داخل جروب الدفعة وأجيب على استفسارات الزملاء.",
              handle_price_objection:
                "أوضح قيمة المحتوى المنظم والمتابعة مقارنة بالوقت الذي يوفره الطالب.",
              needed_subjects: "البرمجة وتراكيب البيانات وقواعد البيانات.",
            },
            agreements: {
              accurateInformation: true,
              noGuaranteedAcceptance: true,
              professionalRepresentation: true,
              noSpamOrMisleadingClaims: true,
              noUnauthorizedPricing: true,
              privacyProcessingConsent: true,
              commercialTermsCommunicated: true,
            },
          }),
        });
        assert.equal(app2Res.status, 201);
        const app2Json = await app2Res.json();
        const [app2Row] =
          await db`select id from ambassador_applications where reference_code = ${app2Json.referenceCode}`;

        // Move to UNDER_REVIEW first
        await fetch(
          origin + `/api/admin/recruitment/applications/${app2Row.id}/status`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Cookie: superAdminCookie,
            },
            body: JSON.stringify({ status: "UNDER_REVIEW" }),
          },
        );

        // Duplicate promo code conflict returns 409
        const dupCodeRes = await fetch(
          origin + `/api/admin/recruitment/applications/${app2Row.id}/accept`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Cookie: superAdminCookie,
            },
            body: JSON.stringify({ promoCode: "MONA2026" }),
          },
        );
        assert.equal(dupCodeRes.status, 409);

        // Unique promo code links directly to existing verified student account without duplicating students
        const linkAcceptRes = await fetch(
          origin + `/api/admin/recruitment/applications/${app2Row.id}/accept`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Cookie: superAdminCookie,
            },
            body: JSON.stringify({ promoCode: "CAIRO2026" }),
          },
        );
        const linkAcceptJson = await linkAcceptRes.json();
        assert.equal(linkAcceptRes.status, 200, JSON.stringify(linkAcceptJson));
        assert.equal(
          linkAcceptJson.result.provisioningMode,
          "linked_existing_account",
        );
        assert.equal(linkAcceptJson.result.studentId, existingStudent.id);
        assert.equal(linkAcceptJson.result.promoCode, "CAIRO2026");

        // Super Admin updates configurable FAQ settings -> reflected publicly
        const settingsRes = await fetch(
          origin + "/api/admin/recruitment/settings",
          {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              Cookie: superAdminCookie,
            },
            body: JSON.stringify({
              applicationsOpen: true,
              faqCommissionsEn:
                "Approved commission terms are configured by the academy.",
              dataRetentionDays: 180,
            }),
          },
        );
        assert.equal(settingsRes.status, 200);
        const publicSettings = await (
          await fetch(origin + "/api/recruitment/settings", {
            headers: recruitHeaders,
          })
        ).json();
        assert.equal(
          publicSettings.settings.faqCommissionsEn,
          "Approved commission terms are configured by the academy.",
        );
      },
    );
  },
);
