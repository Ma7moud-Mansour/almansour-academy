import { chromium } from "playwright-core";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";

// Per-page cold and warm navigations, a fresh context per repetition.
// No input text, targets, URLs, session data or trace bodies are recorded.
export async function devices({
  origin,
  routes,
  admin,
  student,
  log,
  password,
}) {
  const browser = await chromium.launch({
    executablePath: process.env.CAMPUS_BROWSER_PATH,
  });
  const profiles = [
    ["desktop", 1440, 900, 1, 0, 0],
    ["laptop", 1280, 720, 2, 0, 0],
    ["mobile", 390, 844, 1, 0, 0],
    ["fast", 390, 844, 4, 40, 10],
    ["slow", 390, 844, 4, 150, 1.6],
  ];
  try {
    for (const [profile, width, height, cpu, latency, mbps] of profiles) {
      if (process.argv.includes("--layout") && profile !== "slow") continue;
      for (let n = 0; n < 3; n++) {
        const context = await browser.newContext({
          viewport: { width, height },
          isMobile: width < 500,
          hasTouch: width < 500,
        });
        await context.addCookies(
          [student, ...admin.split("; ")].map((s) => ({
            name: s.split("=")[0],
            value: s.split("=")[1],
            url: origin,
          })),
        );
        const page = await context.newPage();
        page.setDefaultTimeout(15000);
        const cdp = await context.newCDPSession(page);
        await cdp.send("Performance.enable");
        await cdp.send("Network.enable");
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
        if (mbps)
          await cdp.send("Network.emulateNetworkConditions", {
            offline: false,
            latency,
            downloadThroughput: mbps * 125000,
            uploadThroughput: mbps * 62500,
          });
        await page.addInitScript(() => {
          window.lab = {
            shifts: [],
            lcp: 0,
            cls: 0,
            blocking: 0,
            interaction: 0,
          };
          for (const type of [
            "largest-contentful-paint",
            "layout-shift",
            "longtask",
            "event",
          ])
            new PerformanceObserver((list) => {
              for (const e of list.getEntries()) {
                if (type === "largest-contentful-paint")
                  window.lab.lcp = e.startTime;
                if (type === "layout-shift" && !e.hadRecentInput) {
                  window.lab.cls += e.value;
                  if (e.value > 0.001)
                    window.lab.shifts.push([
                      Math.round(e.startTime),
                      Math.round(e.value * 1000),
                      ...e.sources.slice(0, 2).map((s) => s.node?.nodeName),
                    ]);
                }
                if (type === "longtask")
                  window.lab.blocking += Math.max(0, e.duration - 50);
                if (type === "event" && e.interactionId)
                  window.lab.interaction = Math.max(
                    window.lab.interaction,
                    e.duration,
                  );
              }
            }).observe({ type, buffered: true, durationThreshold: 16 });
        });
        const metrics = async () =>
          Object.fromEntries(
            (await cdp.send("Performance.getMetrics")).metrics.map((m) => [
              m.name,
              m.value,
            ]),
          );
        for (const [key, selector] of [
          ["home", ".hero h1"],
          ["catalog", "input[name=q]"],
          ["overview", ".teaching-header h1"],
          ...(profile === "desktop" || profile === "fast"
            ? [
                ["people", ".report-entry"],
                ["sales", ".report-entry"],
              ]
            : []),
        ]) {
          await cdp.send("Network.clearBrowserCache");
          for (const cache of ["cold", "warm"]) {
            const start = performance.now();
            const res = await page.goto(origin + routes[key][0], {
              waitUntil: "commit",
            });
            assert.equal(res.status(), 200);
            await page.locator(selector).first().waitFor();
            const content = Math.round(performance.now() - start);
            await page.waitForLoadState("load");
            await sleep(1100);
            const m = await metrics();
            const data = await page.evaluate(() => {
              const nav = performance.getEntriesByType("navigation")[0];
              const r = performance.getEntriesByType("resource");
              return {
                ...window.lab,
                fonts: r
                  .filter((x) => x.name.endsWith(".woff2"))
                  .map((x) => [
                    x.name.split("/").pop().split(".")[0],
                    Math.round(x.startTime),
                    Math.round(x.responseEnd),
                    x.transferSize,
                  ]),
                ttfb: Math.round(nav.responseStart),
                htmlEnd: Math.round(nav.responseEnd),
                nodes: document.querySelectorAll("*").length,
                resources: r.length,
                transfer: r.reduce(
                  (s, e) => s + e.transferSize,
                  nav.transferSize,
                ),
                js: r
                  .filter((e) => e.name.split("?")[0].endsWith(".js"))
                  .reduce((s, e) => s + e.decodedBodySize, 0),
                html: nav.decodedBodySize,
              };
            });
            if (key === "catalog") {
              await page
                .locator(selector)
                .pressSequentially("Course", { delay: 30 });
            } else if (key === "people" || key === "sales") {
              const button = page.locator(".record-links button").first();
              await button.click();
              const detail = page.locator(".report-detail:visible").first();
              await detail.waitFor();
              await detail.locator(".record-grid").waitFor();
              if (key === "people")
                assert.ok(await detail.locator(".record-actions").count());
              await button.click();
            }
            await sleep(250);
            const interaction = await page.evaluate(
              () => window.lab.interaction,
            );
            log([profile, n, key, cache].join("-"), {
              ...data,
              content,
              interaction,
              script: Math.round(1000 * m.ScriptDuration),
              layout: Math.round(1000 * m.LayoutDuration),
              style: Math.round(1000 * m.RecalcStyleDuration),
            });
          }
        }
        if (profile === "desktop" || profile === "fast") {
          await journeys({ page, origin, routes, profile, n, password, log });
        }
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
}

async function journeys({ page, origin, routes, profile, n, password, log }) {
  const nav = async (k) => {
    await page.goto(origin + routes[k][0]);
    await sleep(850);
  };
  async function go(name, selector, expected, target) {
    try {
      const link = page.locator(selector + ":visible").first();
      if (!(await link.count())) {
        const menu = page.locator(".teaching-mobile-nav summary:visible");
        if (await menu.count()) await menu.click();
      }
      await link.waitFor({ timeout: 2000 });
      const t = performance.now();
      await link.click({ timeout: 4000 });
      await page.waitForURL(expected, { timeout: 10000 });
      await page.locator(target).first().waitFor({ timeout: 8000 });
      log(
        "journey-" + profile + "-" + n + "-" + name,
        Math.round(performance.now() - t),
      );
      await sleep(350);
    } catch {
      log("journey-" + profile + "-" + n + "-" + name, "unavailable");
    }
  }
  await nav("home");
  await go("catalog", 'a[href="/courses"]', "**/courses", "input[name=q]");
  await go("detail", 'a[href="/courses/test-1"]', "**/courses/test-1", "h1");
  await go(
    "profile",
    'a[href="/instructors/person-1"]',
    "**/instructors/person-1",
    "h1",
  );
  await nav("dashboard");
  await go(
    "lesson",
    'a[href*="/learn/test-1/lessons/"]',
    "**/lessons/**",
    "h1",
  );
  await nav("instructor");
  await go(
    "teacherSales",
    'a[href*="tab=sales"]',
    (u) => u.searchParams.get("tab") === "sales",
    ".report-entry",
  );
  await nav("admin");
  await go(
    "finance",
    'a[href="/control/teaching"]',
    "**/control/teaching",
    ".teaching-header",
  );
  if (!page.url().includes("/control/teaching")) await nav("overview");
  await go(
    "people",
    'a[href*="tab=people"]',
    (u) => u.searchParams.get("tab") === "people",
    ".report-entry",
  );
  if (profile === "desktop") {
    await page.context().clearCookies();
    await page.goto(origin + "/signin");
    await sleep(500);
    await page
      .locator("input[name=email]")
      .fill("p" + (n + 1) + "@example.test");
    await page.locator("input[name=password]").fill(password);
    const t = performance.now();
    await page.locator(".auth-submit").click();
    await page.locator("a.student-greeting").first().click();
    await page.locator(".student-month-card").first().waitFor();
    log(
      "journey-" + profile + "-" + n + "-signinDashboard",
      Math.round(performance.now() - t),
    );
  }
}
