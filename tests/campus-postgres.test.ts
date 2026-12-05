import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { apply, invite, reviewApplication } from "../app/campus/onboarding.ts";
import {
  quote,
  placeOrder,
  confirmPayment,
  refund,
  releaseDue,
  lockProfile,
  wallet,
} from "../app/campus/finance.ts";
import {
  requestWithdrawal,
  changeWithdrawal,
  openDestination,
} from "../app/campus/payout.ts";
import { saleRows, filters } from "../app/campus/reports.ts";
import { manage } from "../app/campus/management.ts";

const maintenance = process.env.CAMPUS_TEST_DATABASE_URL;
test(
  "Campus program against disposable PostgreSQL",
  { skip: !maintenance },
  async (t) => {
    const url = new URL(maintenance!);
    assert.ok(
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname),
      "Integration tests require a loopback database.",
    );
    const root = postgres(url.href, { max: 1 }),
      name = "campus_test_" + randomUUID().replaceAll("-", "");
    await root`create database ${root(name)}`;
    url.pathname = "/" + name;
    const db = postgres(url.href, { max: 8, onnotice: () => {} });
    const oldKey = process.env.CAMPUS_PAYOUT_KEY;
    process.env.CAMPUS_PAYOUT_KEY = randomBytes(32).toString("base64");
    t.after(async () => {
      await db.end();
      await root`drop database ${root(name)}`;
      await root.end();
      if (oldKey) process.env.CAMPUS_PAYOUT_KEY = oldKey;
      else delete process.env.CAMPUS_PAYOUT_KEY;
    });
    const migrationClient = postgres(url.href, { max: 1, onnotice: () => {} });
    try {
      await migrate(drizzle(migrationClient), {
        migrationsFolder: "./drizzle-pg",
      });
    } finally {
      await migrationClient.end();
    }
    const [admin] =
      await db`insert into admins(full_name,email,role,password_hash,password_salt) values('Test manager','manager@example.test','admin','x','x') returning id`;
    const students =
      await db`insert into students(full_name,email,phone,study_year,faculty,university,password_hash,password_salt)
    select 'Student '||n,'student'||n||'@example.test','010'||lpad(n::text,8,'0'),1,'Engineering','Test University','x','x' from generate_series(1,58)n returning id,email`;
    const [a, b, ...buyers] = students;
    const [course, other] =
      await db`insert into courses(title,slug,description,published,status,price_piasters)
    values('Test course','campus-test','Test',true,'published',60000),('Other','other','Test',true,'published',80000) returning id`;
    const [semester] =
      await db`insert into campus_semesters(name,starts,ends,active) values('First',now()-interval '1 day',now()+interval '1 month',true) returning id`;
    const form = {
      terms: "yes",
      channels: "Campus society",
      motivation: "Help peers",
      whatsapp: "01012345678",
    };
    await t.test(
      "existing student application, approval, email-bound invitation and replay protection",
      async () => {
        await db.begin((tx) => apply(tx, a.id, form));
        await db.begin((tx) => reviewApplication(tx, a.id, "review"));
        await db.begin((tx) => reviewApplication(tx, a.id, "approved"));
        const token = await db.begin((tx) => invite(tx, b.email));
        await assert.rejects(
          db.begin((tx) => apply(tx, buyers[0].id, { terms: "yes", token })),
        );
        await db.begin((tx) => apply(tx, b.id, { terms: "yes", token }));
        await assert.rejects(
          db.begin((tx) => apply(tx, b.id, { terms: "yes", token })),
        );
      },
    );
    const [ap, bp] =
      await db`select * from campus_profiles order by student_id`;
    const [click] =
      await db`insert into campus_clicks(ambassador_id,expires) values(${b.id},now()+interval '30 days') returning id`;
    await t.test(
      "valid code overrides passive attribution, invalid explicit codes fail, restrictions and expiry hold",
      async () => {
        const check = (code: string, student = buyers[0].id, c = course.id) =>
          db.begin((tx) => quote(tx, student, c, code, click.id));
        assert.equal((await check("")).ambassador, b.id);
        assert.equal((await check(ap.code.toLowerCase())).ambassador, a.id);
        await assert.rejects(check("invalid"));
        await assert.rejects(check(ap.code, a.id));
        await db`update campus_profiles set enabled=false where student_id=${a.id}`;
        await assert.rejects(check(ap.code));
        await db`update campus_profiles set enabled=true,expires=now()-interval '1 day' where student_id=${a.id}`;
        await assert.rejects(check(ap.code));
        await db`update campus_profiles set expires=null where student_id=${a.id}`;
        await db`insert into campus_code_courses values(${a.id},${course.id})`;
        await assert.rejects(check(ap.code, buyers[0].id, other.id));
        await db`update campus_clicks set expires=now()-interval '1 day' where id=${click.id}`;
        assert.equal((await check("")).ambassador, null);
        assert.equal(
          (await db`select count(*)::int n from campus_orders`)[0].n,
          0,
        );
      },
    );
    const orders: number[] = [];
    await t.test(
      "a usage cap serializes competing orders and protects a valid order from stale replacement",
      async () => {
        await db`update campus_profiles set usage_limit=1 where student_id=${b.id}`;
        const results = await Promise.allSettled(
          buyers
            .slice(-2)
            .map((buyer) =>
              db.begin((tx) =>
                placeOrder(tx, buyer.id, course.id, bp.code, null, 51000),
              ),
            ),
        );
        assert.equal(
          results.filter((result) => result.status === "fulfilled").length,
          1,
        );
        const [pending] =
          await db`select id,student_id from campus_orders where ambassador_id=${b.id}`;
        await assert.rejects(
          db.begin((tx) =>
            placeOrder(tx, pending.student_id, course.id, ap.code, null, 51000),
          ),
        );
        await db.begin((tx) =>
          manage(tx, admin.id, {
            action: "voidOrder",
            id: pending.id,
            reason: "Cancelled before payment",
          }),
        );
        await assert.rejects(
          db.begin((tx) =>
            confirmPayment(tx, pending.id, 51000, "CANCELLED", admin.id),
          ),
        );
        await assert.rejects(
          db`update campus_ledger set available=1 where ambassador_id=${a.id}`,
        );
      },
    );
    await t.test(
      "50 purchases, concurrent verification, receipt replay, historical rates and rewards",
      async () => {
        await db`insert into campus_rewards(title,threshold,course_id) values('Free course',10,${other.id})`;
        for (const buyer of buyers.slice(0, 50)) {
          orders.push(
            await db.begin((tx) =>
              placeOrder(tx, buyer.id, course.id, ap.code, null, 51000),
            ),
          );
        }
        await assert.rejects(
          db.begin((tx) => confirmPayment(tx, orders[0], 1, "wrong", admin.id)),
        );
        await Promise.all(
          orders.map((id) =>
            db.begin((tx) =>
              confirmPayment(tx, id, 51000, "receipt-" + id, admin.id),
            ),
          ),
        );
        await Promise.all(
          [1, 2].map(() =>
            db.begin((tx) =>
              confirmPayment(
                tx,
                orders[0],
                51000,
                "receipt-" + orders[0],
                admin.id,
              ),
            ),
          ),
        );
        const rows =
          await db`select ordinal,rate,commission from campus_orders order by ordinal`;
        for (const [ordinal, rate] of [
          [1, 1000],
          [9, 1000],
          [10, 1500],
          [24, 1500],
          [25, 2000],
          [49, 2000],
          [50, 2500],
        ]) {
          assert.equal(rows[ordinal - 1].rate, rate);
          assert.equal(rows[ordinal - 1].commission, (51000 * rate) / 10000);
        }
        assert.equal(
          (
            await db`select count(*)::int n from campus_ledger where kind='commission'`
          )[0].n,
          50,
        );
        assert.equal(
          (
            await db`select count(*)::int n from campus_awards where milestone like 'reward:%'`
          )[0].n,
          1,
        );
        assert.equal(
          (
            await db`select count(*)::int n from enrollments where status='active'`
          )[0].n,
          51,
        );
        await assert.rejects(
          db.begin((tx) =>
            placeOrder(tx, buyers[0].id, course.id, ap.code, null, 51000),
          ),
        );
        assert.equal(
          (await saleRows(db, b.id, filters(new URLSearchParams()))).length,
          0,
        );
      },
    );
    const balances = () => db.begin((tx) => wallet(tx, a.id));
    await t.test(
      "holding period and cumulative partial/full reversals conserve every piaster",
      async () => {
        const initial = await balances();
        await db.begin(async (tx) => {
          await lockProfile(tx, a.id);
          await releaseDue(tx, a.id);
        });
        assert.equal((await balances()).available, 0);
        const id = orders[0];
        await db.begin((tx) => refund(tx, id, 11111, "refund-A"));
        await db.begin((tx) => refund(tx, id, 11111, "refund-A"));
        await db.begin((tx) => refund(tx, id, 39889, "refund-B"));
        const [o] = await db`select * from campus_orders where id=${id}`;
        assert.equal(
          (await balances()).pending,
          initial.pending - o.commission,
        );
        assert.equal(
          (
            await db`select status from enrollments where student_id=${o.student_id} and course_id=${course.id}`
          )[0].status,
          "cancelled",
        );
        await db`update campus_orders set maturity=now()-interval '1 second'`;
        await db.begin(async (tx) => {
          await lockProfile(tx, a.id);
          await releaseDue(tx, a.id);
          await releaseDue(tx, a.id);
        });
        const current = await balances();
        assert.equal(current.pending, 0);
        assert.equal(current.available, initial.pending - o.commission);
      },
    );
    await t.test(
      "withdrawal minimum, encryption, concurrency, cancellation ownership and manual settlement",
      async () => {
        const start = (await balances()).available,
          method = "vodafone",
          destination = "01012345678";
        const request = (n: number, key = randomUUID()) =>
          db.begin((tx) =>
            requestWithdrawal(tx, a.id, n, method, destination, key),
          );
        await assert.rejects(request(1));
        const res = await Promise.allSettled([request(start), request(start)]);
        assert.equal(res.filter((r) => r.status === "fulfilled").length, 1);
        const [w] = await db`select * from campus_withdrawals`;
        assert.notEqual(w.destination, destination);
        assert.equal(openDestination(w.destination), destination);
        await assert.rejects(
          db.begin((tx) =>
            changeWithdrawal(tx, w.id, "cancelled", b.id, "", ""),
          ),
        );
        await db.begin((tx) =>
          changeWithdrawal(tx, w.id, "rejected", null, "", ""),
        );
        assert.equal((await balances()).available, start);
        const key = randomUUID(),
          id = await request(start, key);
        assert.equal(await request(start, key), id);
        for (const state of ["approved", "processing", "paid"])
          await db.begin((tx) =>
            changeWithdrawal(
              tx,
              id,
              state,
              null,
              "PAYOUT-1",
              "private receipt 1",
            ),
          );
        const bal = await balances();
        assert.equal(bal.available, 0);
        assert.equal(bal.reserved, 0);
        assert.equal(bal.withdrawn, start);
        await db.begin((tx) => refund(tx, orders[1], 51000, "after-payout"));
        assert.ok((await balances()).available < 0);
        await assert.rejects(request(20000));
      },
    );
    await t.test(
      "new semester resets progression, earlier entries stay fixed, grants do not create commissions",
      async () => {
        await db`update campus_semesters set active=false`;
        await db`insert into campus_semesters(name,starts,ends,active) values('Second',now()-interval '1 hour',now()+interval '1 month',true)`;
        const buyer = buyers[50],
          id = await db.begin((tx) =>
            placeOrder(tx, buyer.id, course.id, ap.code, null, 51000),
          );
        await db.begin((tx) =>
          confirmPayment(tx, id, 51000, "second-term", admin.id),
        );
        const [o] = await db`select * from campus_orders where id=${id}`;
        assert.equal(o.ordinal, 1);
        assert.equal(o.commission, 5100);
        await db`insert into enrollments(student_id,course_id,source) values(${buyers[51].id},${course.id},'admin')`;
        const plain = await db.begin((tx) =>
          placeOrder(tx, buyers[52].id, course.id, "", null, 60000),
        );
        await db.begin((tx) =>
          confirmPayment(tx, plain, 60000, "plain", admin.id),
        );
        assert.equal(
          (
            await db`select count(*)::int n from campus_ledger where order_id=${plain}`
          )[0].n,
          0,
        );
        assert.equal(
          (
            await db`select max(rate) rate from campus_orders where semester_id=${semester.id}`
          )[0].rate,
          2500,
        );
        assert.notEqual(bp.code, ap.code);
      },
    );
    await t.test(
      "server-enforced certification threshold, regeneration, revocation and admin auditing",
      async () => {
        const issue = (owner: number) =>
          db.begin((tx) =>
            manage(tx, admin.id, {
              action: "certificate",
              id: owner,
              semester: semester.id,
              reason: "Test issuance",
            }),
          );
        await assert.rejects(issue(b.id));
        await issue(a.id);
        await issue(a.id);
        const rows =
          await db`select id,revoked from campus_certificates order by created_at`;
        assert.ok(rows[0].revoked);
        assert.equal(rows[1].revoked, null);
        await db.begin((tx) =>
          manage(tx, admin.id, {
            action: "revoke",
            id: rows[1].id,
            reason: "Test revocation",
          }),
        );
        assert.equal(
          (
            await db`select count(*)::int n from audit_logs where action='campus_certificate'`
          )[0].n,
          2,
        );
      },
    );
  },
);
