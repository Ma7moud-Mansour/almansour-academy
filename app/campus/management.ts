import {
  confirmPayment,
  refund,
  lockProfile,
  notice,
  type Tx,
} from "./finance.ts";
import { changeWithdrawal, openDestination } from "./payout.ts";
import { invite, reviewApplication } from "./onboarding.ts";
import {
  field,
  integer,
  money,
  requireValue,
  ruleSet,
  levels,
  tierIndex,
  uuid,
  ProgramError,
} from "./rules.ts";

type Body = Record<string, unknown>;
const optionalInt = (v: unknown, max = 2147483647) =>
  v == null || v === "" ? null : integer(v, 0, max);
const percent = (v: unknown) => integer(money(v), 0, 10000);
const optPercent = (v: unknown) => (v == null || v === "" ? null : percent(v));
function date(v: unknown) {
  const s = field(v, 10);
  requireValue(
    /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)),
    "Invalid date.",
  );
  return s;
}
function choice(v: unknown, options: string[]) {
  requireValue(
    typeof v === "string" && options.includes(v),
    "Invalid selection.",
  );
  return v;
}
async function audit(
  tx: Tx,
  admin: number,
  action: string,
  id: string,
  reason: string,
  before: unknown,
  after: unknown,
) {
  const metadata = tx.json(
    JSON.parse(JSON.stringify({ reason, before, after })),
  );
  await tx`insert into audit_logs(admin_id,action,entity_type,entity_id,metadata) values(${admin},${"campus_" + action},'campus',${id},${metadata}::jsonb)`;
}
export async function manage(
  tx: Tx,
  admin: number,
  b: Body,
): Promise<{ message?: string; notifyStudent?: number }> {
  const action = field(b.action, 40),
    reason = field(b.reason, 500);
  let before: unknown = null,
    after: unknown = null,
    entity = String(b.id ?? ""),
    message: string | undefined,
    notifyStudent: number | undefined;
  switch (action) {
    case "invite": {
      const email = field(b.email, 255);
      const token = await invite(tx, email);
      message = "/ambassadors/apply?invite=" + token;
      after = { email };
      break;
    }
    case "review": {
      const id = integer(b.id),
        status = field(b.status, 20);
      [before] =
        await tx`select status from campus_applications where student_id=${id} for update`;
      await reviewApplication(tx, id, status);
      after = { status };
      notifyStudent = id;
      break;
    }
    case "confirm":
    case "refund": {
      const id = integer(b.id),
        amount = money(b.amount),
        reference = field(b.reference, 120).toUpperCase();
      // Finance services serialize operations using the buyer, profile and order locks.
      [before] =
        await tx`select status,refunded from campus_orders where id=${id}`;
      if (action === "confirm")
        await confirmPayment(tx, id, amount, reference, admin);
      else await refund(tx, id, amount, reference);
      after = { amount, reference };
      break;
    }
    case "voidOrder": {
      const [row] =
        await tx`update campus_orders set status='cancelled' where id=${integer(b.id)} and status='pending' and verified is null returning id,status`;
      requireValue(row, "Only an unverified order can be cancelled.");
      before = { status: "pending" };
      after = row;
      break;
    }
    case "withdrawal":
    case "destination": {
      const id = integer(b.id);
      const [w] =
        await tx`select status,destination from campus_withdrawals where id=${id}`;
      requireValue(w, "Withdrawal unavailable.");
      before = { status: w.status };
      if (action === "destination") {
        message = openDestination(w.destination);
        after = { access: "payout destination viewed" };
      } else {
        const status = choice(b.status, [
          "approved",
          "rejected",
          "processing",
          "paid",
        ]);
        const reference = field(b.reference, 120, false).toUpperCase(),
          proof = field(b.proof, 500, false);
        await changeWithdrawal(tx, id, status, null, reference, proof);
        after = { status, reference };
      }
      break;
    }
    case "policy": {
      [before] = await tx`select * from campus_settings for update`;
      [after] =
        await tx`update campus_settings set price=${integer(money(b.price))},discount=${percent(b.discount)},attribution_days=${integer(b.days, 1, 365)},
        hold_days=${integer(b.hold, 0, 365)},minimum=${integer(money(b.minimum))},schedule_days=${integer(b.schedule, 1, 365)},bank=${b.bank === "yes"},
        certificate_sales=${integer(b.threshold)} where id=1 returning *`;
      break;
    }
    case "semester": {
      const tiers = ruleSet(
        [1, b.silver, b.gold, b.diamond].map((start, i) => [
          start,
          percent(b["rate" + i]),
        ]),
      );
      const start = date(b.start),
        end = date(b.end),
        active = b.active === "yes",
        name = field(b.name, 120);
      requireValue(start < end, "End date must follow the start date.");
      const id = optionalInt(b.id);
      await tx`select id from campus_settings for update`;
      if (id) {
        [before] =
          await tx`select * from campus_semesters where id=${id} for update`;
        requireValue(before, "Semester unavailable.");
      }
      if (active) {
        const displaced =
          await tx`update campus_semesters set active=false where active and id<>${id ?? 0} returning id`;
        for (const s of displaced)
          await audit(
            tx,
            admin,
            action,
            String(s.id),
            reason,
            { active: true },
            { active: false },
          );
      }
      const rows = id
        ? await tx`update campus_semesters set name=${name},starts=${start}::date,ends=${end}::date,active=${active},tiers=${tx.json(tiers)} where id=${id} returning *`
        : await tx`insert into campus_semesters(name,starts,ends,active,tiers) values(${name},${start}::date,${end}::date,${active},${tx.json(tiers)}) returning *`;
      after = rows[0];
      entity = String(rows[0].id);
      break;
    }
    case "profile": {
      const id = integer(b.id),
        old = await lockProfile(tx, id);
      before = {
        ...old,
        courses: (
          await tx`select course_id from campus_code_courses where ambassador_id=${id}`
        ).map((x) => x.course_id),
      };
      const code = field(b.code, 32).toUpperCase();
      requireValue(
        /^[A-Z0-9_-]{3,32}$/.test(code),
        "Use 3–32 letters, digits, hyphens or underscores.",
      );
      const ids = [
        ...new Set(
          field(b.courses, 500, false)
            .split(",")
            .filter((s) => s.trim())
            .map((s) => integer(s.trim())),
        ),
      ];
      const [profile] =
        await tx`update campus_profiles set code=${code},status=${choice(b.status, ["active", "suspended", "inactive"])},university=${field(b.university, 180)},
        leader=${b.leader === "yes"},enabled=${b.enabled === "yes"},discount=${optPercent(b.discount)},custom_rate=${optPercent(b.rate)},expires=${b.expires ? date(b.expires) : null},
        usage_limit=${b.limit ? integer(b.limit) : null},university_only=${b.universityOnly === "yes"} where student_id=${id} returning *`;
      await tx`delete from campus_code_courses where ambassador_id=${id}`;
      for (const course of ids)
        await tx`insert into campus_code_courses(ambassador_id,course_id) values(${id},${course})`;
      after = { ...profile, courses: ids };
      break;
    }
    case "adjust": {
      const id = integer(b.id),
        key = uuid(b.key);
      await lockProfile(tx, id);
      const amount =
        integer(money(b.amount)) *
        (choice(b.direction, ["credit", "debit"]) === "debit" ? -1 : 1);
      await tx`insert into campus_ledger(ambassador_id,event_key,kind,available) values(${id},${"adjust:" + key},'adjustment',${amount})`;
      after = { amount };
      break;
    }
    case "university": {
      const name = field(b.name, 180),
        faculties = field(b.faculties, 1200)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
      [before] =
        await tx`select * from campus_universities where name=${name} for update`;
      [after] =
        await tx`insert into campus_universities(name,faculties) values(${name},${faculties}) on conflict(name) do update set faculties=excluded.faculties returning *`;
      break;
    }
    case "reward": {
      const id = optionalInt(b.id),
        title = field(b.title, 180),
        threshold = integer(b.threshold),
        bonus = money(b.bonus || 0),
        promote = b.promote === "yes",
        course = optionalInt(b.course),
        active = b.active === "yes";
      if (id) {
        [before] =
          await tx`select * from campus_rewards where id=${id} for update`;
        requireValue(before, "Reward unavailable.");
      }
      [after] = id
        ? await tx`update campus_rewards set title=${title},threshold=${threshold},bonus=${bonus},promote=${promote},course_id=${course},active=${active} where id=${id} returning *`
        : await tx`insert into campus_rewards(title,threshold,bonus,promote,course_id,active) values(${title},${threshold},${bonus},${promote},${course},${active}) returning *`;
      break;
    }
    case "fulfill": {
      const id = integer(b.id);
      const [a] =
        await tx`select * from campus_awards where id=${id} for update`;
      requireValue(
        a && (a.bonus > 0 || a.promote) && !a.fulfilled,
        "No outstanding reward.",
      );
      await lockProfile(tx, a.ambassador_id, true);
      const [count] =
        await tx`select count(*)::int sales from campus_orders where ambassador_id=${a.ambassador_id}
        and semester_id=${a.semester_id} and verified is not null and refunded<due and maturity<=now()`;
      requireValue(
        count.sales >= a.threshold,
        "The reward requires qualifying sales past their holding period.",
      );
      if (a.bonus)
        await tx`insert into campus_ledger(ambassador_id,event_key,kind,available) values(${a.ambassador_id},${"bonus:" + id},'bonus',${a.bonus})`;
      if (a.promote)
        await tx`update campus_profiles set leader=true where student_id=${a.ambassador_id}`;
      [after] =
        await tx`update campus_awards set fulfilled=now() where id=${id} returning bonus,promote,fulfilled`;
      await notice(tx, a.ambassador_id, "Reward fulfilled · " + a.title);
      break;
    }
    case "award": {
      const id = integer(b.id),
        semester = integer(b.semester),
        title = choice(b.title, [
          "Campus Champion",
          "Founding Ambassador",
          "Top Performer",
        ]);
      await lockProfile(tx, id);
      await tx`insert into campus_awards(ambassador_id,semester_id,milestone,title) values(${id},${semester},${title},${title})`;
      await notice(tx, id, "Achievement · " + title);
      after = { semester, title };
      break;
    }
    case "certificate": {
      const id = integer(b.id),
        semester = integer(b.semester),
        p = await lockProfile(tx, id, true);
      const [s] =
        await tx`select *,to_char(starts,'YYYY-MM-DD')||' — '||to_char(ends,'YYYY-MM-DD') period from campus_semesters where id=${semester}`;
      const [n] =
        await tx`select count(*)::int total from campus_orders where ambassador_id=${id} and semester_id=${semester} and verified is not null and refunded<due`;
      const [policy] = await tx`select certificate_sales from campus_settings`;
      requireValue(
        s && n.total >= policy.certificate_sales,
        "Certificate milestone has not been met.",
      );
      before =
        await tx`update campus_certificates set revoked=now() where ambassador_id=${id} and semester_id=${semester} and revoked is null returning id`;
      [after] =
        await tx`insert into campus_certificates(ambassador_id,semester_id,name,university,level,period,issued_by)
        select ${id},${semester},full_name,${p.university},${levels[tierIndex(n.total, s.tiers)]},${s.period},${admin} from students where id=${id} returning id`;
      await notice(tx, id, "Certificate issued");
      break;
    }
    case "revoke": {
      const rows =
        await tx`update campus_certificates set revoked=now() where id=${uuid(b.id)} and revoked is null returning id,revoked`;
      requireValue(rows.length, "Certificate unavailable.");
      after = rows[0];
      break;
    }
    case "asset": {
      const id = optionalInt(b.id),
        title = field(b.title, 180),
        category = choice(b.category, [
          "poster",
          "social",
          "story",
          "whatsapp",
          "video",
          "description",
          "campaign",
          "branding",
        ]);
      let url = field(b.url, 1000, false);
      if (url)
        requireValue(
          url === "/almansour-logo.webp" ||
            /^https:\/\//i.test(url) ||
            /^\/api\/campus\/media\/[\da-f-]{36}$/.test(url),
          "Enter an HTTPS asset URL.",
        );
      if (b.image) {
        const data = field(b.image, 490000);
        const buffer = Buffer.from(data, "base64");
        const sharp = (await import("sharp")).default;
        let image: Buffer;
        try {
          const input = sharp(buffer, { limitInputPixels: 12000000 });
          const { format } = await input.metadata();
          requireValue(
            ["jpeg", "png", "webp"].includes(format ?? ""),
            "Unsupported image.",
          );
          image = await input
            .resize({ width: 1600, withoutEnlargement: true })
            .webp({ quality: 85 })
            .toBuffer();
        } catch {
          throw new ProgramError("Upload a valid JPEG, PNG or WebP image.");
        }
        const [media] =
          await tx`insert into campus_media(mime,data) values('image/webp',${image.toString("base64")}) returning id`;
        url = "/api/campus/media/" + media.id;
      }
      const body = field(b.body, 3000, false),
        course = optionalInt(b.course),
        published = b.published === "yes";
      requireValue(url || body, "Supply promotional text or an asset.");
      if (id) {
        [before] =
          await tx`select * from campus_assets where id=${id} for update`;
        requireValue(before, "Resource unavailable.");
      }
      [after] = id
        ? await tx`update campus_assets set title=${title},category=${category},body=${body},url=${url},course_id=${course},published=${published} where id=${id} returning *`
        : await tx`insert into campus_assets(title,category,body,url,course_id,published) values(${title},${category},${body},${url},${course},${published}) returning *`;
      if (published && category === "campaign")
        await tx`insert into campus_notices(student_id,message) select student_id,${title} from campus_profiles where status='active'`;
      break;
    }
    case "removeAsset": {
      [before] =
        await tx`delete from campus_assets where id=${integer(b.id)} returning *`;
      requireValue(before, "Resource unavailable.");
      break;
    }
    default:
      requireValue(false, "Unknown management action.");
  }
  await audit(
    tx,
    admin,
    action,
    entity || String((after as { id?: number } | null)?.id ?? action),
    reason,
    before,
    after,
  );
  return { message, notifyStudent };
}
