import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import {
  allocate,
  distribute,
  split,
  type Sale,
} from "../app/teaching/money.ts";
import { run, type Actor } from "../app/teaching/service.ts";
import { report } from "../app/teaching/reports.ts";
import { verifyOtp } from "../app/teaching/mfa.ts";
import {
  confirmPayment,
  placeOrder,
  refund,
  quote,
} from "../app/campus/finance.ts";
const sale: Sale = {
  receipt: 1,
  course: 1,
  teacher: 1,
  rate: 1500,
  shared: true,
  budget: 0,
  due: 45000,
  discount: 5000,
  refunded: 0,
  commission: 2250,
  fees: 900,
  funding: "shared",
  referral: "shared",
};
test("EGP split, exclusive funding, subsidies and losses", () => {
  const s = split(sale, 2000);
  assert.equal(s.earnings, 33872);
  assert.equal(s.commission, 5978);
  for (const [funding, earnings] of [
    ["shared", 38250],
    ["platform", 42500],
    ["teacher", 37500],
  ] as const)
    assert.equal(
      split({ ...sale, fees: 0, commission: 0, funding }).earnings,
      earnings,
    );
  assert.equal(split({ ...sale, referral: "platform" }).referral_shift, 1913);
  assert.throws(() => split({ ...sale, funding: "teacher", rate: 10000 }));
  assert.equal(split(sale, 50000).loss, 8150);
  assert.equal(split({ ...sale, refunded: 45000 }).loss, 900);
  for (let i = 0; i < 1000; i++) {
    const weights = [i, 999 - i, i % 12];
    assert.equal(
      allocate(i * 73, weights).reduce((x, y) => x + y),
      i * 73,
    );
    for (const rate of [0, 10000, i * 10]) {
      const r = split({ ...sale, refunded: i * 45, rate }, i);
      assert.equal(
        r.cash,
        r.earnings + r.commission + r.expenses + r.ambassador + r.fees - r.loss,
      );
    }
  }
  assert.equal(
    verifyOtp(Buffer.from("12345678901234567890"), "287082", 59000),
    1,
  );
});
test("exact global and scoped distribution with exclusions", () => {
  const sales = [20000, 15000, 10000, 5000].map((x, i) => ({
    ...sale,
    due: x * 100,
    teacher: i + 1,
    course: i + 1,
    budget: 200000,
  }));
  const cost = {
    id: 1,
    amount: 200000,
    scope: "global" as const,
    category: "video",
    teacher: null,
    course: null,
  };
  assert.deepEqual(
    distribute(sales, [cost]).rows.map((r) => r.expenses),
    [80000, 60000, 40000, 20000],
  );
  assert.equal(distribute([], [cost]).overhead, 200000);
  assert.equal(
    distribute(sales, [{ ...cost, scope: "platform" }]).overhead,
    200000,
  );
  assert.deepEqual(
    distribute(sales, [{ ...cost, scope: "course", course: 2 }]).rows.map(
      (r) => r.expenses,
    ),
    [0, 200000, 0, 0],
  );
  assert.equal(
    distribute([{ ...sale, shared: false }], [cost]).overhead,
    200000,
  );
  assert.deepEqual(allocate(2, [1, 1, 1]), [1, 1, 0]);
});
const maintenance = process.env.CAMPUS_TEST_DATABASE_URL;
test(
  "instructor cutover, isolation, approvals, receipts, close, payout and reversal",
  { skip: !maintenance },
  async (t) => {
    const url = new URL(maintenance!);
    assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
    const root = postgres(url.href, { max: 1 }),
      name = "teaching_" + randomUUID().replaceAll("-", "");
    await root`create database ${root(name)}`;
    url.pathname = "/" + name;
    const db = postgres(url.href, {
      max: 6,
      onnotice: () => {},
      connection: { TimeZone: "Africa/Cairo" },
    });
    t.after(async () => {
      await db.end();
      await root`drop database ${root(name)}`;
      await root.end();
    });
    const migration = postgres(url.href, { max: 1, onnotice: () => {} });
    try {
      await migrate(drizzle(migration), { migrationsFolder: "./drizzle-pg" });
    } finally {
      await migration.end();
    }
    await db`insert into admins(full_name,email,role,password_hash,password_salt) values('Owner','o@example.test','super_admin','x','x')`;
    await assert.rejects(db`update admins set active=false`);
    await db`insert into students(full_name,email,phone,study_year,faculty,university,password_hash,password_salt,email_verified_at)
 select 'Student '||n,n||'@example.test','010'||lpad(n::text,8,'0'),1,'Engineering','Test University','x','x',now() from generate_series(1,5)n`;
    const admin = { admin: 1 },
      a = { student: 1 },
      b = { student: 2 };
    const act = (
      actor: Actor,
      action: string,
      body: Record<string, unknown> = {},
    ) =>
      db.begin((tx) => run(tx, actor, { action, ...body })) as Promise<
        Record<string, unknown>
      >;
    const terms = {
      rate: "15",
      budget: "0",
      policy: "shared",
      notice: "Contract A",
    };
    for (const student of [1, 2]) {
      const body = {
        ...terms,
        name: "Lecturer",
        email: student + "@example.test",
      };
      await assert.rejects(act(a, "invite", body));
      const { invite } = await act(admin, "invite", body);
      let token = String(invite).split("#")[1];
      if (student === 1) {
        await db`update teaching_profiles set expires=now()-interval '1 minute' where id=1`;
        await assert.rejects(act(a, "inspect", { token }));
        await act(admin, "status", {
          id: 1,
          status: "deactivated",
          reason: "withdraw",
        });
        const renewed = await act(admin, "resend", { id: 1 });
        await assert.rejects(act(a, "inspect", { token }));
        token = String(renewed.invite).split("#")[1];
      }
      const acceptance = {
        token,
        terms: student,
        agree: "yes",
        name: "Teacher",
      };
      await assert.rejects(act({ student: 3 }, "accept", acceptance));
      await act({ student }, "accept", acceptance);
      await assert.rejects(act({ student }, "accept", acceptance));
    }
    const content = {
      kind: "content",
      price: "500",
      title: "Test course",
      description: "Test course description",
      lessons: [{ module: "Intro", title: "first", minutes: 5, text: "test" }],
      version: 0,
      reason: "Initial",
    };
    const draft = await act(a, "draft", content);
    const course = Number(draft.course);
    await assert.rejects(act(b, "submit", { ...content, course }));
    await assert.rejects(db.begin((tx) => quote(tx, 3, course, "", null)));
    const request = await act(a, "submit", { ...content, course });
    await act(admin, "review", {
      id: request.id,
      status: "changes",
      feedback: "More detail",
    });
    const review = await act(a, "submit", { ...content, course });
    const approve = (id: unknown) =>
      act(admin, "review", { id, status: "approved" });
    await approve(review.id);
    const early = await act(admin, "expense", {
      period: "2025-03",
      category: "marketing",
      amount: "20",
      description: "Before sales",
      paid: "2025-03-01",
      scope: "course",
      target: course,
      reference: "EARLY",
    });
    await assert.rejects(act(admin, "approveCost", { id: early.id }), /budget/);
    await act(admin, "voidCost", { id: early.id });
    await assert.rejects(approve(review.id));
    await assert.rejects(
      db`update courses set price_piasters=1 where id=${course}`,
    );
    const price = await act(a, "submit", {
      kind: "price",
      price: "600",
      course,
      reason: "Revision",
      version: 1,
    });
    const promo = await act(a, "submit", {
      kind: "promo",
      code: "EMTEST",
      discount: "10",
      cap: 1,
      ends: "2099-01-01",
      funding: "shared",
      course,
      version: 1,
      reason: "Launch",
    });
    await db.unsafe(
      "create function short_promo() returns trigger language plpgsql as $$ begin new.ends:=now()+interval '5 minutes';return new;end $$;create trigger shorten before insert on teaching_promos for each row execute function short_promo()",
    );
    await approve(promo.id);
    const orders = await Promise.allSettled(
      [3, 4].map((n) =>
        db.begin((tx) => placeOrder(tx, n, course, "EMTEST", null, 45000)),
      ),
    );
    assert.equal(orders.filter((o) => o.status === "fulfilled").length, 1);
    const [order] = await db`select * from campus_orders`;
    assert.ok(
      (
        await db`select expires=ends matched from campus_orders join teaching_promos on code=promo_code where campus_orders.id=${order.id}`
      )[0].matched,
    );
    await approve(price.id);
    await db`create function test_capture_date() returns trigger language plpgsql as $$begin
     if old.verified is null and new.verified is not null then new.verified:='2025-02-28T22:00:00Z';end if;return new;end $$`;
    await db`create trigger fixture_date before update on campus_orders for each row execute function test_capture_date()`;
    await act(admin, "terms", { ...terms, id: 1, rate: "20" });
    await db.begin((tx) => confirmPayment(tx, order.id, 45000, "RECEIPT", 1));
    await db.begin((tx) => confirmPayment(tx, order.id, 45000, "RECEIPT", 1));
    const newOrder = await db.begin((tx) =>
      placeOrder(tx, 5, course, "", null, 60000),
    );
    const [nextTerms] =
      await db`select rate,gross from teaching_sales join teaching_terms on terms=id where receipt=${newOrder}`;
    assert.equal(nextTerms.rate, 2000);
    assert.equal(nextTerms.gross, 60000);
    const [summary] = await db`select * from teaching_report`;
    assert.equal(summary.rate, 1500);
    assert.equal(summary.gross, 50000);
    const read = (actor: Actor, tab: string) =>
      db.begin((tx) => report(tx, actor, { tab, teacher: 1, course }));
    for (const tab of [
      "courses",
      "requests",
      "sales",
      "students",
      "promos",
      "wallet",
      "lines",
      "payouts",
    ]) {
      assert.equal((await read(b, tab)).rows.length, 0);
      await read(a, tab);
    }
    for (const tab of [
      "overview",
      "terms",
      "people",
      "legacy",
      "expenses",
      "closing",
      "fees",
      "attribution",
      "reconcile",
      "audit",
    ])
      await read(admin, tab);
    await assert.rejects(read(b, "audit"));
    const fixed = await act(admin, "submit", {
      course,
      version: 2,
      kind: "promo",
      reason: "Offer",
      mode: "fixed",
      discount: "25",
      minimum: "400",
      personal: 1,
      cap: 3,
      funding: "platform",
      ends: "2099-01-01",
      code: "EMFIXED",
    });
    await approve(fixed.id);
    assert.equal(
      (await db.begin((tx) => quote(tx, 5, course, "EMFIXED", null))).due,
      57500,
    );
    await assert.rejects(act(b, "cancel", { id: fixed.id }));
    const stale = await act(a, "submit", {
      course,
      version: 2,
      kind: "price",
      reason: "test",
      price: "700",
    });
    await act(admin, "status", { id: 1, status: "suspended", reason: "pause" });
    await assert.rejects(db.begin((tx) => quote(tx, 5, course, "", null)));
    assert.equal(
      (await db`select status from enrollments`)[0].status,
      "active",
    );
    await act(admin, "status", { id: 1, status: "active", reason: "resume" });
    await assert.rejects(db.begin((tx) => quote(tx, 5, course, "", null)));
    await assert.rejects(approve(stale.id));
    await assert.rejects(
      db.begin((tx) => confirmPayment(tx, newOrder, 60000, "LATE", 1)),
    );
    const period = "2025-03";
    // Simulate an earlier capture on this disposable database only.
    await assert.rejects(
      db`update campus_orders set due=0,discount=base where id=${order.id}`,
    );
    assert.equal(summary.period, period);
    const preview = () => act(admin, "preview", { period });
    assert.deepEqual((await preview()).missing, [order.id]);
    await act(admin, "fee", { id: order.id, amount: "9", reference: "F1" });
    const entry = {
      period,
      amount: "1",
      category: "marketing",
      description: "Direct",
      paid: "2025-03-15",
      scope: "teacher",
      target: 1,
      reference: "TEST1",
    };
    const rejected = await act(admin, "expense", entry);
    await assert.rejects(
      act(admin, "approveCost", { id: rejected.id }),
      /budget/,
    );
    await act(admin, "voidCost", { id: rejected.id });
    const correction = await act(admin, "expense", {
      ...entry,
      scope: "platform",
      reference: "TEST2",
    });
    await act(admin, "approveCost", { id: correction.id });
    await act(admin, "reverseCost", { id: correction.id, reason: "duplicate" });
    await assert.rejects(
      act(admin, "reverseCost", { id: correction.id, reason: "duplicate" }),
    );
    const cost = await act(admin, "expense", {
      period,
      amount: "20",
      category: "video",
      description: "Hosting",
      paid: "2025-03-15",
      scope: "global",
      reference: "INV1",
    });
    assert.equal((await preview()).ready, false);
    await act(admin, "approveCost", { id: cost.id });
    const { digest } = await preview();
    const close = { period, digest, reconciled: "yes" };
    await act(admin, "close", close);
    await act(admin, "close", close);
    const [line] = await db`select * from teaching_lines`;
    assert.equal(Number(line.earnings), 35785);
    await assert.rejects(db`delete from teaching_lines`);
    await act(a, "profile", { name: "Test", destination: "1234" });
    const reserve = (requestKey = crypto.randomUUID()) =>
      act(admin, "reserve", { requestKey, teacher: 1, period, amount: "300" });
    const attempts = await Promise.allSettled([reserve(), reserve()]);
    assert.equal(attempts.filter((r) => r.status === "fulfilled").length, 1);
    const [p] = await db`select id from teaching_payouts`;
    await act(admin, "transfer", { id: p.id, status: "failed" });
    const key = crypto.randomUUID();
    const [second, replay] = await Promise.all([reserve(key), reserve(key)]);
    assert.equal(replay.id, second.id);
    assert.equal((await reserve(key)).id, second.id);
    await assert.rejects(
      act(admin, "reserve", {
        requestKey: key,
        teacher: 1,
        period,
        amount: "1",
      }),
    );
    await assert.rejects(
      act(admin, "transfer", { id: second.id, status: "paid" }),
    );
    await act(admin, "transfer", {
      id: second.id,
      status: "paid",
      reference: "WIRE",
    });
    await db.unsafe(
      "create function backdate_refund() returns trigger language plpgsql as $$ begin new.created_at:='2025-05-01 01:00:00+03';return new;end $$; create trigger backdate before insert on campus_refunds for each row execute function backdate_refund()",
    );
    const pending = await act(admin, "reserve", {
      teacher: 1,
      period,
      requestKey: crypto.randomUUID(),
      amount: "1",
    });
    await db.begin((tx) => refund(tx, order.id, 25000, "R1"));
    await assert.rejects(
      act(admin, "transfer", {
        id: pending.id,
        status: "paid",
        reference: "BLOCK1",
      }),
      /reconciliation/,
    );
    await db.begin((tx) => refund(tx, order.id, 20000, "R2"));
    await assert.rejects(
      act(admin, "transfer", {
        id: pending.id,
        status: "paid",
        reference: "BLOCK2",
      }),
      /reconciliation/,
    );
    await act(admin, "transfer", { id: pending.id, status: "cancelled" });
    await assert.rejects(db.begin((tx) => refund(tx, order.id, 1, "R3")));
    assert.deepEqual(
      (await act(admin, "preview", { period: "2025-04" })).lines,
      [],
    );
    const cash: { rows: Record<string, unknown>[] } = await read(a, "cash");
    assert.equal(
      Number(cash.rows.find((r) => r.period === "2025-05")?.net),
      -45000,
    );
    assert.equal(
      Number(cash.rows.find((r) => r.period === "2025-03")?.net),
      45000,
    );
    await assert.rejects(
      act(admin, "preview", { period: "2025-06" }),
      /earlier adjustments/,
    );
    const next = await act(admin, "preview", { period: "2025-05" });
    await act(admin, "close", {
      period: "2025-05",
      digest: next.digest,
      reconciled: "yes",
    });
    assert.equal(
      Number(
        (await db`select sum(balance) balance from teaching_wallet`)[0].balance,
      ),
      -30000,
    );
    assert.equal(
      (
        await db`select count(*)::int n from teaching_audit where detail::text like '%digest%'`
      )[0].n,
      0,
    );
  },
);

test(
  "0015 leaves verified legacy receipts and access intact on cutover",
  { skip: !maintenance },
  async (t) => {
    const url = new URL(maintenance!);
    assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
    const root = postgres(url.href, { max: 1 }),
      name = "legacy_" + randomUUID().replaceAll("-", "");
    await root`create database ${root(name)}`;
    url.pathname = "/" + name;
    const db = postgres(url.href, { max: 1, onnotice: () => {} });
    t.after(async () => {
      await db.end();
      await root`drop database ${root(name)}`;
      await root.end();
    });
    const { readMigrationFiles } = await import("drizzle-orm/migrator");
    const migrations = readMigrationFiles({ migrationsFolder: "./drizzle-pg" });
    for (const migration of migrations.slice(0, 15))
      for (const sql of migration.sql) await db.unsafe(sql);
    await db`insert into students(full_name,email,phone,study_year,faculty,university,password_hash,password_salt) values('Legacy','legacy@example.test','01000111111',1,'Test','Cairo','x','x')`;
    await db`insert into courses(title,description,slug,published,status,price_piasters) values('Legacy','Test','old-path',true,'published',55000)`;
    await db`insert into enrollments(student_id,course_id,source) values(1,1,'purchase')`;
    await db`insert into campus_orders(student_id,course_id,base,discount,due,status,verified,expires,reference) values(1,1,55000,5000,50000,'confirmed',now(),now(),'LEGACY')`;
    for (const sql of migrations[15].sql) await db.unsafe(sql);
    const [legacy] =
      await db`select c.slug,c.id,c.price_piasters,e.status,o.due from courses c join enrollments e on e.course_id=c.id join campus_orders o on o.course_id=c.id`;
    assert.deepEqual(
      { ...legacy },
      {
        slug: "old-path",
        id: 1,
        price_piasters: 55000,
        status: "active",
        due: 50000,
      },
    );
    assert.equal((await db`select * from teaching_report`).length, 0);
    assert.equal((await db`select * from teaching_wallet`).length, 0);
  },
);
