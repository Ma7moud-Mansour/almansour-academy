import assert from "node:assert/strict";
import sharp from "sharp";
export async function checkUi({ browser, origin, get, student, owner, t }) {
  const page = await browser.newPage({ viewport: { width: 390, height: 840 } });
  page.setDefaultTimeout(5000);
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
  await page.context().addCookies(
    [student, ...owner.split("; ")].map((pair) => ({
      name: pair.split("=")[0],
      value: pair.split("=")[1],
      url: origin,
    })),
  );
  await page.goto(origin + "/ambassadors/recruit/apply");
  await page.getByRole("button", { name: "التالي" }).click();
  await page.locator("#fullName[aria-invalid=true]").waitFor();
  await page.waitForFunction(
    () =>
      document.activeElement?.id === "fullName" &&
      document.activeElement.getBoundingClientRect().top > 76,
  );
  assert.ok(
    await page
      .locator("#fullName")
      .evaluate(
        (el) =>
          el === document.activeElement &&
          el.getBoundingClientRect().top > 76 &&
          !!document.getElementById(el.getAttribute("aria-describedby")),
      ),
  );
  await page.goto(origin + "/control");
  await page.locator(".control-menu-button").click();
  await page.getByRole("dialog").waitFor();
  for (const key of ["Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab", "Tab"]) {
    await page.keyboard.press(key);
    assert.ok(
      await page.evaluate(
        () => !!document.activeElement.closest("[role=dialog]"),
      ),
    );
  }
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  assert.ok(
    await page
      .locator(".control-menu-button")
      .evaluate((el) => el === document.activeElement),
  );
  await page.goto(origin + "/control/teaching/1?tab=public&lang=en");
  const vis = page.getByRole("checkbox", { name: "Public visibility" });
  assert.ok(await vis.isDisabled());
  await page.locator("#publish-hint").waitFor();
  // A high-resolution phone photo can exceed 16 MP even below the byte limit.
  const phonePhoto = await sharp({
    create: { width: 4800, height: 3600, channels: 3, background: "#4178ea" },
  })
    .jpeg()
    .toBuffer();
  assert.ok(phonePhoto.length < 320 * 1024);
  await page.getByLabel("Portrait", { exact: true }).setInputFiles({
    name: "phone.jpg",
    mimeType: "image/jpeg",
    buffer: phonePhoto,
  });
  const portrait = page.getByAltText("Current portrait");
  await portrait.waitFor();
  const resized = Buffer.from(
    (await portrait.getAttribute("src")).split(",")[1],
    "base64",
  );
  const meta = await sharp(resized).metadata();
  assert.deepEqual([meta.width, meta.height], [1600, 1200]);
  for (const tab of "overview people requests courses legacy sales students promos attribution cash reconcile fees expenses closing lines wallet payouts terms audit".split(
    " ",
  )) {
    const r = await get(
      "/control/teaching?tab=" +
        tab +
        "&lang=en&teacher=1&course=1&period=2026-12",
      { headers: { cookie: owner } },
    );
    const markup = await r.text();
    assert.equal(r.status, 200, tab);
    assert.ok(markup.includes("teaching-data-card"), tab + " failed to render");
  }
  await page.goto(origin + "/control/teaching?tab=people&lang=en");
  for (const width of [360, 390, 768, 1024, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: 850 });
    await page.locator(".report-entry").first().waitFor();
    assert.ok(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth + 1 &&
          document.querySelector(".report-view").scrollWidth <=
            document.querySelector(".report-view").clientWidth + 1,
      ),
      "people overflow " + width,
    );
  }
  const firstRow = page.locator(".report-entry").first();
  await firstRow.getByRole("button").click();
  const detail = page.locator(".report-detail:visible");
  await detail.getByText("Change status", { exact: true }).first().click();
  const status = detail.locator("select[name=status]");
  assert.equal(await status.inputValue(), "");
  await status.selectOption("suspended");
  await detail.locator("input[name=reason]").fill("Cancellation test");
  await detail.getByRole("button", { name: "Change status" }).click();
  const confirmation = page.getByRole("dialog");
  assert.match(await confirmation.innerText(), /Private 4/);
  await confirmation.getByRole("button", { name: "Cancel" }).click();
  assert.ok(await firstRow.getByText("active", { exact: true }).isVisible());
  await page.goto(
    origin + "/control/ambassadors/applications?tab=universities",
  );
  await page.getByRole("button", { name: "إضافة جامعة" }).click();
  await page.locator("#u-name:focus").waitFor();
  for (const [path, api, empty] of [
    ["audit", "audit", "لا توجد عمليات مسجلة بعد."],
    ["reviews", "reviews", "لا توجد تقييمات من الطلاب حتى الآن."],
  ]) {
    let release;
    const blocked = new Promise((resolve) => {
      release = resolve;
    });
    let initial = true;
    await page.route("**/api/admin/" + api, async (route) => {
      if (initial) {
        initial = false;
        await blocked;
        await route.fulfill({ status: 503, json: {} });
      } else await route.fulfill({ json: { items: [] } });
    });
    await page.goto(origin + "/control/" + path);
    await page.getByText("جارٍ التحميل…", { exact: true }).waitFor();
    assert.equal(await page.getByText(empty).count(), 0);
    release();
    await page
      .getByRole("alert")
      .filter({ hasText: "تعذّر تحميل البيانات" })
      .waitFor();
    assert.equal(await page.getByText(empty).count(), 0);
    await page.getByRole("button", { name: "إعادة المحاولة" }).click();
    await page.getByText(empty).waitFor();
  }
  const grades = [];
  await page.route("**/api/admin/grading", async (route) => {
    if (route.request().method() === "PUT") {
      grades.push(route.request().postDataJSON());
      return route.fulfill({ json: { ok: true } });
    }
    const items = ["assignment", "quiz"].map((kind) => ({
      kind,
      attemptId: 1,
      answerId: 1,
      assessmentTitle: kind,
      studentName: "Student",
      question: "Test",
      textAnswer: "Response",
      points: 5,
    }));
    return route.fulfill({ json: { items } });
  });
  await page.goto(origin + "/control/grading");
  const answers = page.locator(".grading-list article");
  const assignment = answers.filter({ hasText: "assignment" });
  const quiz = answers.filter({ hasText: "quiz" });
  await assignment.getByRole("spinbutton").fill("4");
  assert.equal(await quiz.getByRole("spinbutton").inputValue(), "");
  assert.ok(await quiz.getByRole("button").isDisabled());
  await quiz.getByRole("spinbutton").fill("0");
  await quiz.getByRole("button").click();
  await page.getByText("تم حفظ الدرجة").waitFor();
  assert.deepEqual(grades, [{ kind: "quiz", answerId: 1, awardedPoints: "0" }]);
  assert.equal(await assignment.getByRole("spinbutton").inputValue(), "4");
  await page.goto(origin + "/instructor?tab=courses&lang=en");
  await page.locator(".teaching-action summary").first().click();
  const title = page.locator(".teaching-action input[name=title]").first();
  await title.fill("Draft restored");
  await page.getByRole("button", { name: "Save in tab" }).click();
  await page.reload();
  await page.locator(".teaching-action summary").first().click();
  await page.getByRole("button", { name: "Restore tab draft" }).click();
  assert.equal(await title.inputValue(), "Draft restored");
  await page.goto(origin + "/instructor?tab=courses&course=1&lang=en");
  await page.locator('details[data-kind="content"] summary').first().click();
  assert.ok(
    await page
      .locator('details[data-kind="content"] input[name=price]')
      .evaluate((el) => el.readOnly),
  );
  await page.getByRole("button", { name: "Open price request" }).click();
  await page
    .locator('details[data-kind="price"] input[name=price]:focus')
    .waitFor();
  await page.locator('details[data-kind="promo"] summary').first().click();
  const code = page.locator('details[data-kind="promo"] input[name=code]');
  for (const [input, valid] of [
    ["EMa1", false],
    ["EMA123", true],
    ["EM_2a", false],
  ]) {
    await code.fill(input);
    assert.equal(await code.evaluate((e) => e.checkValidity()), valid);
  }
  assert.deepEqual(pageErrors, []);
  await page.close();
  for (let i = 0; i < 4; i++) {
    const page = await browser.newPage({
      viewport: { width: 1366, height: 768 },
    });
    await page.addInitScript(() => {
      window.events = [];
      new PerformanceObserver((list) =>
        list.getEntries().forEach((e) => {
          if (!e.hadRecentInput)
            window.events.push({
              time: e.startTime,
              score: e.value,
              el: e.sources.map((s) => [
                s.node?.parentElement?.className,
                s.node?.className,
                s.previousRect.y,
                s.currentRect.y,
              ]),
            });
        }),
      ).observe({ type: "layout-shift", buffered: true });
      new PerformanceObserver(
        (list) => (window.lcp = list.getEntries().at(-1).startTime),
      ).observe({ type: "largest-contentful-paint", buffered: true });
    });
    if (i === 0)
      await page.route(/woff2/, async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 850));
        await route.continue();
      });
    await page.goto(origin + "/ambassadors/recruit");
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1200);
    const result = await page.evaluate(() => ({
      lcp: window.lcp,
      cls: window.events.reduce((a, b) => a + b.score, 0),
      events: window.events.filter((e) => e.score > 0.005),
      y: document
        .querySelector(".recruit-hero-actions")
        ?.getBoundingClientRect().top,
    }));
    t.diagnostic(JSON.stringify(result));
    assert.ok(result.cls < 0.1);
    assert.ok(result.y > 0 && result.y < 768);
    await page.close();
  }
}
