import { sql } from "drizzle-orm";
import {
  pgTable,
  serial,
  integer,
  text,
  jsonb,
  timestamp,
  boolean,
  index,
  uniqueIndex,
  check,
  uuid,
} from "drizzle-orm/pg-core";
import { students, courses, admins } from "./schema";

const id = () => serial("id").primaryKey();
const time = (name: string) => timestamp(name, { withTimezone: true });
const created = () => time("created_at").notNull().defaultNow();
const student = () =>
  integer("student_id")
    .notNull()
    .references(() => students.id);
const owner = () =>
  integer("ambassador_id")
    .notNull()
    .references(() => campusProfiles.studentId);
const semester = () =>
  integer("semester_id")
    .notNull()
    .references(() => campusSemesters.id);

export const campusSettings = pgTable(
  "campus_settings",
  {
    id: integer("id").primaryKey().default(1),
    price: integer("price").notNull().default(60000),
    discount: integer("discount").notNull().default(1500),
    attributionDays: integer("attribution_days").notNull().default(30),
    holdDays: integer("hold_days").notNull().default(14),
    minimum: integer("minimum").notNull().default(20000),
    scheduleDays: integer("schedule_days").notNull().default(14),
    bank: boolean("bank").notNull().default(false),
    certificateSales: integer("certificate_sales").notNull().default(10),
  },
  (t) => [
    check(
      "campus_policy_bounds",
      sql`${t.id}=1 and ${t.discount} between 0 and 10000 and ${t.minimum}>0 and ${t.holdDays}>=0 and ${t.price}>0 and ${t.attributionDays}>0 and ${t.scheduleDays}>0 and ${t.certificateSales}>0`,
    ),
  ],
);

export const campusSemesters = pgTable(
  "campus_semesters",
  {
    id: id(),
    name: text("name").notNull(),
    starts: time("starts").notNull(),
    ends: time("ends").notNull(),
    active: boolean("active").notNull().default(false),
    tiers: jsonb("tiers")
      .notNull()
      .default(sql`'[[1,1000],[10,1500],[25,2000],[50,2500]]'::jsonb`),
  },
  (t) => [
    check("campus_dates", sql`${t.ends}>${t.starts}`),
    uniqueIndex("campus_active_semester")
      .on(t.active)
      .where(sql`active`),
  ],
);

export const campusApplications = pgTable("campus_applications", {
  studentId: student().primaryKey(),
  details: jsonb("details").notNull(),
  status: text("status").notNull().default("submitted"),
  createdAt: created(),
});
export const campusInvites = pgTable("campus_invites", {
  id: id(),
  email: text("email").notNull(),
  digest: text("digest").notNull().unique(),
  expires: time("expires").notNull(),
  accepted: time("accepted"),
});
export const campusProfiles = pgTable(
  "campus_profiles",
  {
    studentId: student().primaryKey(),
    ambassadorUid: text("ambassador_uid").unique(),
    levelId: integer("level_id"),
    code: text("code").notNull().unique(),
    university: text("university").notNull(),
    status: text("status").notNull().default("active"),
    leader: boolean("leader").notNull().default(false),
    visible: boolean("visible").notNull().default(false),
    enabled: boolean("enabled").notNull().default(true),
    discount: integer("discount"),
    customRate: integer("custom_rate"),
    expires: time("expires"),
    usageLimit: integer("usage_limit"),
    universityOnly: boolean("university_only").notNull().default(false),
    createdAt: created(),
  },
  (t) => [
    check(
      "campus_code_bounds",
      sql`${t.discount} between 0 and 10000 and ${t.customRate} between 0 and 10000 and ${t.usageLimit}>0`,
    ),
    index("campus_university").on(t.university),
  ],
);
export const campusCourses = pgTable(
  "campus_code_courses",
  {
    ambassadorId: owner(),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id),
  },
  (t) => [uniqueIndex("campus_code_course").on(t.ambassadorId, t.courseId)],
);
export const campusClicks = pgTable(
  "campus_clicks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ambassadorId: owner(),
    createdAt: created(),
    expires: time("expires").notNull(),
  },
  (t) => [index("campus_click_dates").on(t.ambassadorId, t.createdAt)],
);
export const campusOrders = pgTable(
  "campus_orders",
  {
    id: id(),
    studentId: student(),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id),
    ambassadorId: integer("ambassador_id").references(
      () => campusProfiles.studentId,
    ),
    semesterId: integer("semester_id").references(() => campusSemesters.id),
    promoCode: text("promo_code"),
    clickId: uuid("click_id").references(() => campusClicks.id),
    base: integer("base").notNull(),
    discount: integer("discount").notNull(),
    due: integer("due").notNull(),
    status: text("status").notNull().default("pending"),
    expires: time("expires").notNull(),
    createdAt: created(),
    verified: time("verified"),
    reference: text("reference").unique(),
    rate: integer("rate"),
    commission: integer("commission").notNull().default(0),
    refunded: integer("refunded").notNull().default(0),
    maturity: time("maturity"),
    released: time("released"),
    ordinal: integer("ordinal"),
  },
  (t) => [
    check(
      "campus_order_amount",
      sql`${t.base}>=0 and ${t.discount} between 0 and ${t.base} and ${t.due}=${t.base}-${t.discount} and ${t.refunded} between 0 and ${t.due} and ${t.commission} between 0 and ${t.due} and ${t.ambassadorId}<>${t.studentId}`,
    ),
    uniqueIndex("campus_pending_order")
      .on(t.studentId, t.courseId)
      .where(sql`status='pending'`),
    index("campus_sale_dates").on(t.ambassadorId, t.semesterId, t.verified),
    index("campus_unreleased")
      .on(t.maturity, t.ambassadorId)
      .where(
        sql`verified is not null and released is null and ambassador_id is not null`,
      ),
  ],
);
export const campusRefunds = pgTable("campus_refunds", {
  id: id(),
  orderId: integer("order_id")
    .notNull()
    .references(() => campusOrders.id),
  reference: text("reference").notNull().unique(),
  amount: integer("amount").notNull(),
  createdAt: created(),
}, (t) => [index("campus_refund_order").on(t.orderId)]);
export const campusWithdrawals = pgTable(
  "campus_withdrawals",
  {
    id: id(),
    ambassadorId: owner(),
    requestKey: uuid("request_key").notNull(),
    amount: integer("amount").notNull(),
    method: text("method").notNull(),
    destination: text("destination").notNull(),
    mask: text("mask").notNull(),
    status: text("status").notNull().default("pending"),
    reference: text("reference").unique(),
    proof: text("proof"),
    createdAt: created(),
  },
  (t) => [
    uniqueIndex("campus_withdraw_once").on(t.ambassadorId, t.requestKey),
    check("campus_withdraw_positive", sql`${t.amount}>0`),
  ],
);
export const campusLedger = pgTable(
  "campus_ledger",
  {
    id: id(),
    ambassadorId: owner(),
    eventKey: text("event_key").notNull().unique(),
    kind: text("kind").notNull(),
    orderId: integer("order_id").references(() => campusOrders.id),
    withdrawalId: integer("withdrawal_id").references(
      () => campusWithdrawals.id,
    ),
    pending: integer("pending").notNull().default(0),
    available: integer("available").notNull().default(0),
    reserved: integer("reserved").notNull().default(0),
    withdrawn: integer("withdrawn").notNull().default(0),
    createdAt: created(),
  },
  (t) => [
    index("campus_ledger_owner").on(t.ambassadorId, t.id),
    index("campus_ledger_order").on(t.orderId).where(sql`${t.orderId} is not null`),
  ],
);
export const campusNotices = pgTable(
  "campus_notices",
  {
    id: id(),
    studentId: student(),
    message: text("message").notNull(),
    createdAt: created(),
  },
  (t) => [index("campus_notices_owner").on(t.studentId, t.id)],
);
export const campusUniversities = pgTable("campus_universities", {
  id: id(),
  name: text("name").unique().notNull(),
  nameEn: text("name_en"),
  category: text("category").notNull().default("public"),
  governorate: text("governorate"),
  faculties: text("faculties").array().notNull(),
  active: boolean("active").notNull().default(true),
});
export const campusMedia = pgTable("campus_media", {
  id: uuid("id").primaryKey().defaultRandom(),
  data: text("data").notNull(),
  mime: text("mime").notNull(),
});
export const campusAssets = pgTable("campus_assets", {
  id: id(),
  title: text("title").notNull(),
  category: text("category").notNull(),
  courseId: integer("course_id").references(() => courses.id),
  url: text("url"),
  body: text("body"),
  published: boolean("published").notNull().default(true),
  createdAt: created(),
});
export const campusRewards = pgTable("campus_rewards", {
  id: id(),
  title: text("title").notNull(),
  threshold: integer("threshold").notNull(),
  bonus: integer("bonus").notNull().default(0),
  promote: boolean("promote").notNull().default(false),
  courseId: integer("course_id").references(() => courses.id),
  active: boolean("active").notNull().default(true),
});
export const campusAwards = pgTable(
  "campus_awards",
  {
    id: id(),
    ambassadorId: owner(),
    semesterId: semester(),
    milestone: text("milestone").notNull(),
    threshold: integer("threshold"),
    bonus: integer("bonus").notNull().default(0),
    promote: boolean("promote").notNull().default(false),
    fulfilled: time("fulfilled"),
    title: text("title").notNull(),
    createdAt: created(),
  },
  (t) => [
    uniqueIndex("campus_award_once").on(
      t.ambassadorId,
      t.semesterId,
      t.milestone,
    ),
  ],
);
export const campusCertificates = pgTable(
  "campus_certificates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ambassadorId: owner(),
    semesterId: semester(),
    name: text("name").notNull(),
    university: text("university").notNull(),
    level: text("level").notNull(),
    period: text("period").notNull(),
    issuedBy: integer("issued_by")
      .notNull()
      .references(() => admins.id),
    revoked: time("revoked"),
    createdAt: created(),
  },
  (t) => [
    uniqueIndex("campus_valid_certificate")
      .on(t.ambassadorId, t.semesterId)
      .where(sql`revoked is null`),
  ],
);
