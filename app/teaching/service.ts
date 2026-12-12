import { randomBytes, createHash, randomUUID } from "node:crypto";
import type { Tx } from "../campus/finance.ts";
import { field, integer, money, requireValue } from "../campus/rules.ts";
import { accounting } from "./finance.ts";

type Body = Record<string, unknown>;
export type Actor =
  | { admin: number; student?: never; instructor?: never }
  | { student: number; admin?: never; instructor?: never }
  | { instructor: number; admin?: never; student?: never };
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const percent = (v: unknown) => integer(money(v), 0, 10000);
export async function audit(
  tx: Tx,
  a: Actor,
  action: string,
  entity: string,
  detail: unknown,
) {
  await tx`insert into teaching_audit(actor,action,entity,detail) values(${a.admin ? "admin:" + a.admin : a.instructor ? "instructor:" + a.instructor : "student:" + a.student},${action},${entity},${tx.json(JSON.parse(JSON.stringify(detail)))})`;
}
export async function profile(tx: Tx, actor: Actor) {
  const identity = actor.instructor ? tx`account_id=${integer(actor.instructor)}` : tx`student=${integer(actor.student)}`;
  const [p] =
    await tx`select id,name,bio,can_edit,status,destination,agreement,accepted from teaching_profiles where ${identity} and status='active' for share`;
  requireValue(p, "عضوية التدريس غير نشطة");
  return p;
}
async function terms(tx: Tx, teacher: number, admin: number, b: Body) {
  requireValue(
    ["platform", "shared"].includes(String(b.policy)),
    "Invalid expense policy",
  );
  const [row] =
    await tx`insert into teaching_terms(teacher,rate,shared,budget,notice,creator,referral)
 values(${teacher},${percent(b.rate)},${b.policy === "shared"},${money(b.budget)},${field(b.notice, 500)},${admin},${field(b.referral ?? "shared", 10)}) returning *`;
  return row;
}
async function invitation(tx: Tx, admin: number, b: Body) {
  const token = randomBytes(32).toString("hex");
  let id: number;
  if (b.action === "invite") {
    const email = field(b.email, 255).toLowerCase();
    requireValue(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), "Invalid email");
    const [p] =
      await tx`insert into teaching_profiles(email,name) values(${email},${field(b.name, 160)}) on conflict(email) do nothing returning id`;
    requireValue(
      p,
      "البريد مسجل بالفعل في قائمة المحاضرين. لو الدعوة لسه معلقة، استخدم تجديد الدعوة لإرسال رابط جديد.",
    );
    id = p.id;
    await terms(tx, id, admin, b);
  } else id = integer(b.id);
  const [row] =
    await tx`update teaching_profiles set status='invited',digest=${digest(token)},expires=clock_timestamp()+interval '72 hours' where id=${id} and status in ('invited','deactivated') and accepted is null returning id,email,name,expires`;
  requireValue(row, "Invitation unavailable");
  await audit(tx, { admin }, String(b.action), String(id), {});
  return invitationResult(row, token);
}
function invitationResult(row: Record<string, unknown>, token: string) {
  return {
    invite: "/instructor#" + token,
    recipient: String(row.email),
    instructorName: String(row.name),
    expiresAt: (row.expires as Date).toISOString(),
  };
}
export async function acceptInvitation(tx: Tx, student: number | null, b: Body) {
  const [row] =
    await tx`select p.id,t.id terms,t.notice,t.rate,t.shared,t.budget,t.referral from teaching_profiles p
 join lateral (select * from teaching_terms where teacher=p.id order by starts desc limit 1)t on true
 ${student === null ? tx`join teaching_accounts a on a.teacher=p.id` : tx`join students s on s.email=p.email and s.id=${student} and s.active and s.email_verified_at is not null`}
 where status='invited' and digest=${digest(field(b.token, 64))} and expires>clock_timestamp() for update of p`;
  requireValue(row, "الدعوة غير صالحة أو لا تخص هذا الحساب");
  if (b.action === "inspect") return { offer: row };
  requireValue(
    row.terms === integer(b.terms) && b.agree === "yes",
    "Review current terms",
  );
  await tx`update teaching_profiles set student=${student},account_id=${student === null ? row.id : null},status='active',accepted=now(),digest=null,expires=null,agreement=${String(row.terms)},name=${field(b.name, 160)} where id=${row.id}`;
  await audit(tx, student === null ? { instructor: row.id } : { student }, "accept", String(row.id), { terms: row.terms });
  return {};
}
const url = (v: unknown) => {
  const text = field(v, 1500, false);
  if (!text) return null;
  requireValue(
    URL.canParse(text) &&
      new URL(text).protocol === "https:" &&
      !new URL(text).username,
    "HTTPS links only",
  );
  return text;
};
function content(b: Body) {
  const rows = Array.isArray(b.lessons) ? b.lessons : [];
  requireValue(rows.length > 0 && rows.length <= 250, "Add 1–250 lessons");
  const lessons = rows.map((l: Body) => {
    const video = url(l.video),
      attachment = url(l.attachment),
      text = field(l.text, 10000, false);
    requireValue(video || text || attachment, "Add lesson content");
    return {
      id: l.id ? integer(l.id) : null,
      module: field(l.module, 200),
      title: field(l.title, 200),
      minutes: integer(l.minutes, 0, 1440),
      video,
      attachment,
      text,
    };
  });
  return {
    title: field(b.title, 200),
    description: field(b.description, 5000),
    tag: field(b.tag, 80, false),
    requirements: field(b.requirements, 1000, false),
    thumbnail: url(b.thumbnail),
    lessons,
  };
}
export async function curriculum(tx: Tx, course: number) {
  return tx`select l.id,m.title module,l.title,l.duration_minutes minutes,l.video_url video,l.attachment_url attachment,l.content as text from lessons l join course_modules m on m.id=l.module_id where m.course_id=${course} and m.published and l.published order by m.sort_order,m.id,l.sort_order,l.id`;
}
async function submit(tx: Tx, teacher: number, b: Body) {
  const kind = field(b.kind, 10);
  requireValue(
    ["content", "price", "promo"].includes(kind),
    "Invalid proposal",
  );
  let id = b.course ? integer(b.course) : 0;
  if (!id) {
    requireValue(kind === "content", "Select course");
    const [course] =
      await tx`insert into courses(title,slug,description) values(${field(b.title, 200)},${"course-" + randomUUID()},${field(b.description, 5000)}) returning id`;
    id = course.id;
    await tx`insert into teaching_courses(course,teacher) values(${id},${teacher})`;
  }
  const [live] =
    await tx`select m.version,c.title,c.tag,c.description,c.requirements,c.thumbnail_url thumbnail,c.price_piasters price from teaching_courses m join courses c on c.id=m.course where course=${id} and teacher=${teacher} for update`;
  requireValue(
    live && live.version === integer(b.version, 0),
    "راجع النسخة الحالية قبل الإرسال",
  );
  requireValue(kind === "content" || live.version > 0, "Publish course first");
  let proposal;
  if (kind === "promo") {
    const code = field(b.code, 26).toUpperCase();
    requireValue(
      /^EM[A-Z0-9]{3,24}$/.test(code),
      "Use EM plus 3–24 letters or digits",
    );
    requireValue(
      ["platform", "shared", "teacher"].includes(String(b.funding)),
      "Invalid funding",
    );
    proposal = {
      code,
      fixed: b.mode === "fixed",
      minimum: money(b.minimum || "0"),
      personal: integer(b.personal || b.cap),
      discount:
        b.mode === "fixed"
          ? integer(money(b.discount))
          : integer(percent(b.discount), 1, 9999),
      cap: integer(b.cap),
      ends: field(b.ends, 10),
      funding: field(b.funding, 10),
    };
  } else {
    const price = money(b.price);
    if (kind === "content") {
      requireValue(
        !live.version || price === live.price,
        "Use separate price request",
      );
      live.lessons = await curriculum(tx, id);
      proposal = { ...content(b), price };
      const ids = new Set(proposal.lessons.map((l) => l.id).filter(Boolean));
      requireValue(
        ids.size === proposal.lessons.filter((l) => l.id).length &&
          ids.size === live.lessons.length &&
          live.lessons.every((l: { id: number }) => ids.has(l.id)),
        "Preserve existing lesson IDs",
      );
    } else proposal = { price };
  }
  await tx`update teaching_requests set status='cancelled' where course=${id} and kind=${kind} and status='draft'`;
  const [req] =
    await tx`insert into teaching_requests(course,version,kind,proposal,previous,status,reason) values(${id},${live.version},${kind},${tx.json(proposal)},${tx.json(live)},${b.action === "draft" ? "draft" : "pending"},${field(b.reason, 500)}) returning id`;
  return { id: req.id, course: id };
}
async function review(tx: Tx, admin: number, b: Body) {
  const status = field(b.status, 12);
  requireValue(
    ["approved", "changes", "rejected"].includes(status),
    "Invalid decision",
  );
  const [r] =
    await tx`select r.*,m.version current_version,p.status membership from teaching_requests r join teaching_courses m on m.course=r.course join teaching_profiles p on p.id=m.teacher where r.id=${integer(b.id)} and r.status='pending' for update`;
  requireValue(r, "Request no longer pending");
  if (status === "approved") {
    requireValue(
      r.current_version === r.version && r.membership === "active",
      "Stale request or inactive instructor",
    );
    const v = r.proposal;
    if (r.kind === "promo") {
      await tx`select pg_advisory_xact_lock(hashtext(${v.code}))`;
      const [collision] =
        await tx`select 1 from campus_profiles where code=${v.code}`;
      requireValue(!collision, "Ambassador code exists");
      await tx`insert into teaching_promos(code,request,course,discount,starts,ends,cap,funding,fixed,minimum,personal) values(${v.code},${r.id},${r.course},${v.discount},now(),${v.ends}::date at time zone 'Africa/Cairo',${v.cap},${v.funding},${v.fixed},${v.minimum},${v.personal})`;
    } else {
      await tx`select set_config('teaching.review','approved',true)`;
      if (r.kind === "content") {
        await tx`update courses set title=${v.title},description=${v.description},requirements=${v.requirements},thumbnail_url=${v.thumbnail},tag=${v.tag},published=true,status='published',published_at=coalesce(published_at,now()) where id=${r.course}`;
        const modules = new Map<string, number>();
        const existing =
          await tx`select id,title from course_modules where course_id=${r.course} and published order by id for update`;
        const attached =
          await tx`select module_id from assignments where course_id=${r.course} and module_id is not null union select module_id from quizzes where course_id=${r.course} and module_id is not null`;
        const pinned = new Set(attached.map((item) => item.module_id));
        const original =
          await tx`select l.id,l.module_id,l.type from lessons l join course_modules m on m.id=l.module_id where m.course_id=${r.course} and l.published and m.published`;
        const previous = new Map(original.map((item) => [item.id, item]));
        for (const [i, l] of v.lessons.entries()) {
          const prior = previous.get(l.id);
          const same = existing.find((item) => item.title === l.module);
          if (same) modules.set(l.module, same.id);
          if (!modules.has(l.module)) {
            const [m] =
              await tx`insert into course_modules(course_id,title,sort_order,published) values(${r.course},${l.module},${i},true) returning id`;
            modules.set(l.module, m.id);
          }
          requireValue(
            !prior ||
              !pinned.has(prior.module_id) ||
              prior.module_id === modules.get(l.module),
            "Cannot move a lesson out of an assessed module",
          );
          const data = {
            module_id: modules.get(l.module)!,
            title: l.title,
            duration_minutes: l.minutes,
            video_url: l.video,
            attachment_url: l.attachment,
            content: l.text,
            type:
              prior?.type === "live" && l.video
                ? "live"
                : l.video
                  ? "video"
                  : l.attachment && !l.text
                    ? "file"
                    : "article",
            sort_order: i,
          };
          if (l.id) {
            const [updated] =
              await tx`update lessons set ${tx(data)},updated_at=now() where id=${l.id} and module_id in (select id from course_modules where course_id=${r.course}) returning id`;
            requireValue(updated, "Invalid lesson");
          } else
            await tx`insert into lessons ${tx({ ...data, slug: randomUUID(), description: l.title, published: true, published_at: new Date() })}`;
        }
        await tx`update course_modules m set published=false where course_id=${r.course} and not exists(select from assignments where module_id=m.id) and not exists(select from quizzes where module_id=m.id) and not exists(select from lessons where module_id=m.id)`;
      }
      await tx`update courses set price_piasters=${v.price},updated_at=now() where id=${r.course}`;
      await tx`update teaching_courses set version=version+1,selling=case when ${r.kind}='content' then true else selling end where course=${r.course}`;
    }
  }
  await tx`update teaching_requests set status=${status},feedback=${field(b.feedback, 500, status !== "approved")},reviewer=${admin},reviewed=now() where id=${r.id}`;
  return { status, course: r.course };
}

export async function run(tx: Tx, a: Actor, b: Body) {
  const action = field(b.action, 24);
  requireValue(action === b.action, "Invalid action");
  let detail: Record<string, unknown> = {};
  if (a.admin) {
    const admin = a.admin;
    const [owner] =
      await tx`select 1 from admins where id=${admin} and active and role='super_admin' for share`;
    requireValue(owner, "Unauthorized");
    if (action === "invite" || action === "resend")
      return invitation(tx, admin, b);
    if (action === "submit") {
      const [m] =
        await tx`select teacher from teaching_courses where course=${integer(b.course)}`;
      requireValue(
        m && ["price", "promo"].includes(String(b.kind)),
        "Invalid request",
      );
      detail = await submit(tx, m.teacher, b);
    } else if (action === "review") detail = await review(tx, admin, b);
    else if (action === "status" || action === "terms" || action === "edit") {
      const id = integer(b.id);
      const [p] =
        await tx`select status,name,can_edit,accepted from teaching_profiles where id=${id} for update`;
      requireValue(p, "Unknown instructor");
      if (action === "terms") {
        requireValue(p.accepted, "Accept initial terms first");
        const [before] =
          await tx`select * from teaching_terms where teacher=${id} order by starts desc limit 1`;
        detail = { before, after: await terms(tx, id, admin, b) };
      } else if (action === "edit") {
        const [after] =
          await tx`update teaching_profiles set name=${field(b.name, 160)},can_edit=${b.permission === "edit"} where id=${id} returning name,can_edit`;
        detail = { before: p, after };
      } else {
        const status = field(b.status);
        requireValue(
          ["suspended", "active", "deactivated"].includes(status) &&
            (p.accepted || status === "deactivated"),
          "Invalid status",
        );
        await tx`update teaching_profiles set status=${status},digest=null where id=${id}`;
        if (status !== "active") {
          await tx`delete from teaching_sessions where teacher=${id}`;
          await tx`delete from teaching_password_resets where teacher=${id}`;
          await tx`select set_config('teaching.review','approved',true)`;
          await tx`update courses set published=false where id in (select course from teaching_courses where teacher=${id})`;
          await tx`update teaching_courses set selling=false,version=case when version=0 then 0 else version+1 end where teacher=${id}`;
        }
        detail = { before: p.status, status, reason: field(b.reason, 500) };
      }
    } else if (action === "map") {
      const id = integer(b.id),
        teacher = integer(b.teacher);
      const [p] =
        await tx`select id from teaching_profiles where id=${teacher} and status='active' for share`;
      const [c] =
        await tx`select published,status,price_piasters,instructor_id from courses where id=${id} for update`;
      const [pending] =
        await tx`select 1 from campus_orders where course_id=${id} and status='pending' and expires>now()`;
      requireValue(
        p && c && !pending,
        "Invalid ownership or pending legacy order",
      );
      // Retire the legacy staff assignment only on explicit ownership cutover.
      if (c.instructor_id)
        await tx`update courses set instructor_id=null where id=${id}`;
      await tx`insert into teaching_courses(course,teacher,version,selling) values(${id},${teacher},${c.status === "published" ? 1 : 0},${c.published && c.status === "published"})`;
      detail = { teacher, reason: field(b.reason, 500), before: c };
    } else if (action === "visibility") {
      const id = integer(b.id),
        selling = b.selling === "yes";
      const [m] =
        await tx`select m.version from teaching_courses m join teaching_profiles p on p.id=m.teacher join courses c on c.id=m.course where m.course=${id} and p.status='active' and c.status='published' for update`;
      requireValue(m, "No approved course");
      await tx`select set_config('teaching.review','approved',true)`;
      await tx`update courses set published=${selling} where id=${id}`;
      await tx`update teaching_courses set selling=${selling},version=version+1 where course=${id}`;
      detail = { selling, reason: field(b.reason, 500) };
    } else if (action === "promoStatus") {
      const [row] =
        await tx`update teaching_promos set enabled=${b.enabled === "yes"} where code=${field(b.code).toUpperCase()} returning code,enabled`;
      requireValue(row, "Code not found");
      detail = row;
    } else {
      const result = await accounting(tx, admin, b);
      if (action === "preview") return result;
      detail = {
        ...result,
        amount: b.amount,
        status: b.status,
        period: b.period,
        teacher: b.teacher,
        reason: field(b.reason, 500, false),
      };
    }
  } else {
    if (action === "accept" || action === "inspect")
      return acceptInvitation(tx, integer(a.student), b);
    const p = await profile(tx, a);
    if (action === "profile") {
      const [updated] =
        await tx`update teaching_profiles set name=${field(b.name, 160)},bio=${field(b.bio, 600, false)},destination=${field(b.destination, 4)} where id=${p.id} returning id`;
      detail = updated;
    } else if (action === "cancel") {
      const [row] =
        await tx`update teaching_requests set status='cancelled' where id=${integer(b.id)} and status in ('pending','draft') and course in (select course from teaching_courses where teacher=${p.id}) returning id`;
      requireValue(row, "Invalid request");
      detail = row;
    } else {
      requireValue(
        p.can_edit && ["submit", "draft"].includes(action),
        "غير مصرح",
      );
      detail = await submit(tx, p.id, b);
    }
  }
  await audit(
    tx,
    a,
    action,
    String(detail.id ?? b.id ?? b.period ?? b.code ?? "").slice(0, 40),
    detail,
  );
  return detail;
}
