import type { TransactionSql } from "postgres";
import { calculatePrice } from "../pricing.ts";
import {
  levels,
  proportion,
  requireValue,
  tierIndex,
  type Tiers,
} from "./rules.ts";
export type Tx = TransactionSql<Record<string, never>>;
export async function notice(tx: Tx, student: number, message: string) {
  await tx`insert into campus_notices(student_id,message) values(${student},${message})`;
}
export async function lockProfile(tx: Tx, student: number, active = false) {
  const [profile] =
    await tx`select p.*,s.active as student_active from campus_profiles p join students s on s.id=p.student_id where p.student_id=${student} for update of p`;
  requireValue(
    profile &&
      (!active || (profile.status === "active" && profile.student_active)),
    "Active ambassador access required.",
  );
  return profile;
}
export async function wallet(tx: Tx, student: number) {
  const [balance] =
    await tx`select coalesce(sum(pending),0)::text pending,coalesce(sum(available),0)::text available,
    coalesce(sum(reserved),0)::text reserved,coalesce(sum(withdrawn),0)::text withdrawn from campus_ledger where ambassador_id=${student}`;
  const totals = {
    pending: Number(balance.pending),
    available: Number(balance.available),
    reserved: Number(balance.reserved),
    withdrawn: Number(balance.withdrawn),
  };
  requireValue(
    Object.values(totals).every(Number.isSafeInteger),
    "Wallet total exceeds the supported range.",
  );
  return totals;
}
export async function quote(
  tx: Tx,
  buyer: number,
  courseId: number,
  explicit: string,
  click: string | null,
) {
  const [course] =
    await tx`select price_piasters as "pricePiasters", discount_type as "discountType",discount_value as "discountValue",
    discount_starts_at as "discountStartsAt",discount_ends_at as "discountEndsAt" from courses where id=${courseId} and published and status='published' for share`;
  const [owner] =
    await tx`select m.*,p.status from teaching_courses m join teaching_profiles p on p.id=m.teacher where course=${courseId} for share`;
  requireValue(
    !owner || (owner.selling && owner.status === "active"),
    "Course unavailable.",
  );
  requireValue(course, "Course unavailable.");
  const base = calculatePrice({
    pricePiasters: course.pricePiasters,
    ...course,
  }).finalPrice;
  const [terms] = owner
    ? await tx`select id,rate,referral from teaching_terms where teacher=${owner.teacher} order by starts desc limit 1`
    : [];
  requireValue(!owner || terms, "Missing agreement.");
  const snapshot = {
    terms: terms?.id,
    version: owner?.version,
    gross: course.pricePiasters,
    funding: "shared",
    referral: terms?.referral ?? "shared",
    promo: null as string | null,
  };
  const [campaign] = explicit
    ? await tx`select * from teaching_promos where code=${explicit.toUpperCase()} for update`
    : [];
  if (campaign) {
    const [valid] =
      await tx`select 1 from teaching_promos p where p.code=${campaign.code} and enabled and course=${courseId} and starts<=now() and ends>now()
    and minimum<=${base} and personal>(select count(*) from teaching_sales t join campus_orders o on o.id=t.receipt where t.promo=p.code and o.verified is not null and o.refunded<o.due and o.student_id=${buyer})
    and cap>(select count(*) from teaching_sales t join campus_orders o on o.id=t.receipt where t.promo=p.code and
      ((o.verified is not null and o.refunded<o.due) or (o.status='pending' and expires>now() and o.student_id<>${buyer})))`;
    const discount = campaign.fixed
      ? campaign.discount
      : proportion(base, campaign.discount, 10000);
    requireValue(
      valid &&
        discount > 0 &&
        discount < base &&
        terms &&
        (campaign.funding !== "teacher" ||
          discount <= proportion(base, 10000 - terms.rate, 10000)),
      "Promo unavailable.",
    );

    return {
      base,
      discount,
      due: base - discount,
      ambassador: null,
      semester: null,
      promoCode: campaign.code,
      clickId: null,
      snapshot: {
        ...snapshot,
        promo: campaign.code,
        funding: campaign.funding,
      },
    };
  }
  const [match] =
    await tx`select p.student_id from campus_profiles p where p.code=${explicit.toUpperCase()} or
    (${explicit}='' and exists(select 1 from campus_clicks c where c.id=${click}::uuid and c.ambassador_id=p.student_id and c.expires>now()))`;
  if (match) await lockProfile(tx, match.student_id);
  const [eligible] = match
    ? await tx`select p.student_id,p.code,s.id semester,coalesce(p.discount,k.discount) discount,
      (select id from campus_clicks where id=${click}::uuid and ambassador_id=p.student_id and expires>now()) click_id from campus_profiles p
    join students a on a.id=p.student_id and a.active
    join campus_semesters s on s.active and now()>=s.starts and now()<s.ends cross join campus_settings k
    where p.student_id=${match.student_id} and (${explicit}='' or p.code=${explicit.toUpperCase()}) and p.student_id<>${buyer} and p.enabled and p.status='active' and (p.expires is null or p.expires>now())
    and (not p.university_only or p.university=(select university from students where id=${buyer}))
    and (not exists(select 1 from campus_code_courses where ambassador_id=p.student_id) or exists(select 1 from campus_code_courses where ambassador_id=p.student_id and course_id=${courseId}))
    and (p.usage_limit is null or p.usage_limit>(select count(*) from campus_orders where ambassador_id=p.student_id and
      (verified is not null or (status='pending' and expires>now() and (student_id,course_id)<>(${buyer},${courseId})))))`
    : [];
  requireValue(
    !explicit || eligible,
    "This promo code is unavailable for this purchase.",
  );
  const discount = eligible ? proportion(base, eligible.discount, 10000) : 0;
  return {
    base,
    snapshot,
    discount,
    due: base - discount,
    ambassador: eligible?.student_id ?? null,
    semester: eligible?.semester ?? null,
    promoCode: eligible?.code ?? null,
    clickId: eligible?.click_id ?? null,
  };
}
export async function placeOrder(
  tx: Tx,
  buyer: number,
  course: number,
  code: string,
  click: string | null,
  expected: number,
  replacing?: number,
) {
  await tx`select id from students where id=${buyer} for update`;
  const [access] =
    await tx`select id from enrollments where student_id=${buyer} and course_id=${course} and status in ('active','completed')`;
  requireValue(!access, "You already have course access.");
  const q = await quote(tx, buyer, course, code, click);
  requireValue(
    q.due === expected && q.due > 0,
    "Review the current course price before ordering.",
  );
  const [old] =
    await tx`select *,expires>clock_timestamp() valid from campus_orders where student_id=${buyer} and course_id=${course} and status='pending' for update`;
  if (
    old?.valid &&
    old.base === q.base &&
    old.due === q.due &&
    old.ambassador_id === q.ambassador &&
    old.promo_code === q.promoCode &&
    old.semester_id === q.semester
  )
    return old.id as number;
  requireValue(
    !old?.valid || old.id === replacing,
    "An order already exists. Reload and review it before replacing it.",
  );
  if (old)
    await tx`update campus_orders set status='cancelled' where id=${old.id}`;
  const [row] =
    await tx`insert into campus_orders(student_id,course_id,base,discount,due,ambassador_id,semester_id,promo_code,click_id,expires)
    values(${buyer},${course},${q.base},${q.discount},${q.due},${q.ambassador},${q.semester},${q.promoCode},${q.clickId},least(now()+interval '24 hours',(select ends from campus_semesters where id=${q.semester}),(select ends from teaching_promos where code=${q.snapshot.promo}),(select expires from campus_profiles where student_id=${q.ambassador}))) returning id`;
  const s = q.snapshot;
  if (s.terms)
    await tx`insert into teaching_sales(receipt,course,terms,version,gross,promo,funding,referral) values(${row.id},${course},${s.terms},${s.version},${s.gross},${s.promo},${s.funding},${s.referral})`;
  return row.id as number;
}
async function lockedOrder(tx: Tx, id: number) {
  const [identity] =
    await tx`select student_id,ambassador_id from campus_orders where id=${id}`;
  requireValue(identity, "Order unavailable.");
  await tx`select id from students where id=${identity.student_id} for update`;
  const profile = identity.ambassador_id
    ? await lockProfile(tx, identity.ambassador_id)
    : null;
  const [order] =
    await tx`select *,expires>clock_timestamp() valid from campus_orders where id=${id} for update`;
  return { order, profile };
}
export async function confirmPayment(
  tx: Tx,
  id: number,
  paid: number,
  reference: string,
  admin: number,
) {
  const { order: o, profile } = await lockedOrder(tx, id);
  requireValue(paid === o.due, "Received amount differs from the order.");
  if (o.verified) {
    requireValue(
      o.reference === reference,
      "Order already verified against another receipt.",
    );
    return;
  }
  requireValue(
    o.status === "pending" &&
      o.valid &&
      (!profile || (profile.status === "active" && profile.student_active)),
    "This order is no longer eligible.",
  );
  const [mapped] =
    await tx`select selling,status from teaching_courses join teaching_profiles on teacher=id where course=${o.course_id} for share`;
  requireValue(
    !mapped || (mapped.selling && mapped.status === "active"),
    "Course no longer for sale.",
  );
  if (mapped) await tx`select pg_advisory_xact_lock_shared(664422)`;
  const [granted] =
    await tx`insert into enrollments(student_id,course_id,source,granted_by) values(${o.student_id},${o.course_id},'purchase',${admin})
    on conflict(student_id,course_id) do update set status='active',source='purchase',granted_by=excluded.granted_by,revoked_at=null,completed_at=null,updated_at=now()
    where enrollments.status in ('suspended','cancelled') returning id`;
  requireValue(
    granted,
    "Course access already exists. Reconcile this receipt manually.",
  );
  await tx`select refresh_completion(${o.course_id},${o.student_id})`;
  let rate = 0,
    ordinal = 0;
  if (profile) {
    const [semester] =
      await tx`select tiers from campus_semesters where id=${o.semester_id} and active and now()>=starts and now()<ends for share`;
    requireValue(
      semester,
      "Semester closed. Reconcile the order before accepting payment.",
    );
    const [count] =
      await tx`select count(*)::int total from campus_orders where ambassador_id=${o.ambassador_id} and semester_id=${o.semester_id} and verified is not null and refunded<due`;
    ordinal = count.total + 1;
    const tiers = semester.tiers as Tiers,
      idx = tierIndex(ordinal, tiers);
    rate = profile.custom_rate ?? tiers[idx][1];
    if (idx && ordinal === tiers[idx][0])
      await notice(tx, o.ambassador_id, `Level · ${levels[idx]}`);
  }
  const commission = proportion(paid, rate, 10000);
  await tx`update campus_orders set status='confirmed',verified=clock_timestamp(),reference=${reference},rate=${rate},commission=${commission},ordinal=${ordinal},
    maturity=now()+(select hold_days from campus_settings)*interval '1 day' where id=${id}`;
  if (profile) {
    await tx`insert into campus_ledger(ambassador_id,event_key,kind,order_id,pending) values(${o.ambassador_id},${"sale:" + id},'commission',${id},${commission})`;
    await notice(
      tx,
      o.ambassador_id,
      `Confirmed sale #${id} · Pending commission EGP ${(commission / 100).toFixed(2)}`,
    );
    const rewards =
      await tx`select 'reward:'||id milestone,title,course_id,threshold,bonus,promote from campus_rewards where active and threshold<=${ordinal}`;
    for (const n of [1, 10, 25, 50, 100])
      if (ordinal >= n)
        rewards.push({
          milestone: "sales:" + n,
          title: n === 1 ? "First sale" : n + " successful sales",
          course_id: null,
        });
    for (const reward of rewards) {
      const [award] =
        await tx`insert into campus_awards(ambassador_id,semester_id,milestone,title,threshold,bonus,promote)
          values(${o.ambassador_id},${o.semester_id},${reward.milestone},${reward.title},${reward.threshold ?? null},${reward.bonus ?? 0},${reward.promote ?? false})
          on conflict do nothing returning id`;
      if (award) {
        await notice(tx, o.ambassador_id, "Achievement · " + reward.title);
        if (reward.course_id)
          await tx`insert into enrollments(student_id,course_id,source,granted_by) values(${o.ambassador_id},${reward.course_id},'admin',${admin}) on conflict do nothing`;
      }
    }
  }
}
export async function refund(
  tx: Tx,
  id: number,
  amount: number,
  reference: string,
) {
  const { order: o } = await lockedOrder(tx, id);
  const [prior] =
    await tx`select order_id,amount from campus_refunds where reference=${reference}`;
  if (prior) {
    requireValue(
      prior.order_id === id && prior.amount === amount,
      "Refund reference already used.",
    );
    return;
  }
  requireValue(
    o.verified && amount > 0 && amount <= o.due - o.refunded,
    "Invalid refund amount.",
  );
  await tx`select pg_advisory_xact_lock_shared(664422)`;
  const total = o.refunded + amount,
    full = total === o.due;
  const reversal =
    proportion(o.commission, total, o.due) -
    proportion(o.commission, o.refunded, o.due);
  const [r] =
    await tx`insert into campus_refunds(order_id,amount,reference) values(${id},${amount},${reference}) returning id`;
  await tx`update campus_orders set refunded=${total},status=${full ? "refunded" : "partial"} where id=${id}`;
  if (o.ambassador_id)
    await tx`insert into campus_ledger(ambassador_id,event_key,kind,order_id,pending,available) values(${o.ambassador_id},${"refund:" + r.id},'reversal',${id},${o.released ? 0 : -reversal},${o.released ? -reversal : 0})`;
  if (full)
    await tx`update enrollments set status='cancelled',revoked_at=now(),updated_at=now() where student_id=${o.student_id} and course_id=${o.course_id} and source='purchase' and not exists
    (select 1 from campus_orders where student_id=${o.student_id} and course_id=${o.course_id} and id<>${id} and verified>${o.verified} and refunded<due)`;
}
// Caller holds the ambassador profile row until commit.
export async function releaseDue(tx: Tx, student: number) {
  const due =
    await tx`update campus_orders set released=now() where ambassador_id=${student} and verified is not null and released is null and maturity<=now() returning id,due,refunded,commission`;
  for (const o of due) {
    const amount = o.commission - proportion(o.commission, o.refunded, o.due);
    await tx`insert into campus_ledger(ambassador_id,event_key,kind,order_id,pending,available) values(${student},${"release:" + o.id},'release',${o.id},${-amount},${amount})`;
    if (amount) await notice(tx, student, `Commission available · #${o.id}`);
  }
}
