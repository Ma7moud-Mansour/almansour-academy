// Local benchmark helpers. Only loaded by scripts/performance.mjs.
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright-core";
export const runtimeProbe = `
import { PerformanceObserver } from "node:perf_hooks";
let prev=performance.eventLoopUtilization(),gc=0,total=0,worst=0;
new PerformanceObserver(list=>{
 for(const e of list.getEntries()){gc++;total+=e.duration;worst=Math.max(worst,e.duration)}
}).observe({entryTypes:['gc']});
setInterval(()=>{
 const {rss,heapUsed,heapTotal,external,arrayBuffers}=process.memoryUsage()
 const elu=performance.eventLoopUtilization(prev).utilization;prev=performance.eventLoopUtilization()
 const resources=process.getActiveResourcesInfo()
 process.send?.({runtime:{...Object.fromEntries(Object.entries({rss,heapUsed,heapTotal,external,arrayBuffers}).map(([k,v])=>[k,Math.round(v/104857.6)/10])),elu:Math.round(elu*1000)/1000,gc,gcMs:Math.round(total),gcMax:Math.round(worst),resources:resources.length,timers:resources.filter(x=>x==="Timeout").length,sockets:resources.filter(x=>x.includes("TCP")).length}})
 gc=total=worst=0
},1000).unref()
`;
export async function endurance({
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
}) {
  const browser = await chromium.launch({
    executablePath: process.env.CAMPUS_BROWSER_PATH,
  });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(8500);
    await page.context().addCookies(
      [student, ...admin.split("; ")].map((v) => ({
        name: v.split("=")[0],
        value: v.split("=")[1],
        url: origin,
      })),
    );
    let browserErrors = 0;
    page.on("pageerror", () => browserErrors++);
    page.on("response", (r) => {
      if (r.status() >= 400) browserErrors++;
    });
    const cdp = await page.context().newCDPSession(page);
    const paths = [
      ...[
        "home",
        "catalog",
        "person",
        "dashboard",
        "learning",
        "instructor",
        "admin",
        "people",
        "overview",
        "sales",
        "financeAPI",
        "promos",
      ].map((k) => routes[k]),
      ["/courses?q=Course&page=2"],
    ];
    const quant = (a, k) => pct(a.map((v) => v[k]));
    const max = (a, k) => Math.max(...a.map((v) => v[k]));
    const sum = (a, k) => a.reduce((s, v) => s + v[k], 0);
    let iteration = 0;
    await sleep(2200);
    for (let i = 0; i <= 31; i++) {
      const started = performance.now(),
        times = [];
      let errors = 0,
        connections = 0;
      const dbCount = async () => {
        const [row] =
          await db`select count(*)::int n from pg_stat_activity where datname=current_database() and pid<>pg_backend_pid()`;
        connections = Math.max(connections, row.n);
        return row.n;
      };
      if (i > 0) {
        runtime.length = 0;
        samples.length = 0;
        if (i === 31) {
          await sleep(60000);
        } else {
          const ui = async () => {
            try {
              await page.goto(origin + "/control/assignments");
              await page.locator(".assignment-month button").first().click();
              await page
                .getByRole("dialog")
                .locator("select[name=moduleId]")
                .waitFor();
              await page.keyboard.press("Escape");
              await page.getByRole("dialog").waitFor({ state: "hidden" });
              await page.goto(origin + "/dashboard");
            } catch {
              browserErrors++;
            }
          };
          const actions = ui();
          while (performance.now() - started < 60000) {
            const t = performance.now();
            try {
              times.push((await request(paths[iteration++ % paths.length])).ms);
            } catch {
              errors++;
            }
            if (iteration % 5 === 0) await dbCount();
            await sleep(Math.max(1, 1000 - (performance.now() - t)));
          }
          await actions;
        }
      }
      const dbEnd = await dbCount();
      const dom = await cdp.send("Memory.getDOMCounters");
      log("minute" + i, {
        utc: new Date().toISOString(),
        n: times.length,
        errors,
        browserErrors,
        ...(times.length ? { p50: pct(times), p95: pct(times, 0.95) } : {}),
        mem: runtime.at(-1),
        rssPeak: max(runtime, "rss"),
        heapLow: Math.min(...runtime.map((s) => s.heapUsed)),
        gcCount: sum(runtime, "gc"),
        gcMs: sum(runtime, "gcMs"),
        gcMax: max(runtime, "gcMax"),
        eluMedian: quant(runtime, "elu"),
        eluPeak: max(runtime, "elu"),
        lagMax: max(samples, "lag"),
        connections,
        dbEnd,
        dom,
        browserHeapMiB: Math.round(
          (await cdp.send("Runtime.getHeapUsage")).usedSize / 1048576,
        ),
      });
    }
  } finally {
    await browser.close();
  }
}
