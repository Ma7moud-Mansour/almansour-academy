import sharp from "sharp";
import {
  portraitMaxBytes,
  portraitMaxPixels,
  portraitMinSide,
} from "./portrait.ts";
import type { Tx } from "../campus/finance.ts";
import { integer, requireValue, ProgramError } from "../campus/rules.ts";
import { audit, profile, type Actor } from "./service.ts";
import {
  readBio,
  completion,
  textValue,
  slugBase,
  type Options,
  type Bio,
} from "./bio.ts";

type Body = Record<string, unknown>;
const flags = [
  "visible",
  "featured",
  "founder",
  "show_students",
  "show_links",
] as const;
const defaults: Options = {
  slug: "",
  visible: false,
  featured: false,
  founder: false,
  show_links: false,
  show_students: false,
  priority: 100,
};

async function portrait(
  tx: Tx,
  teacher: number,
  input: unknown,
  previous: number | null,
) {
  if (input === undefined) return previous;
  if (input === null) return null;
  requireValue(
    typeof input === "string" &&
      input.length <= 480000 &&
      /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(input),
    "اختر صورة JPEG أو PNG أو WebP · JPEG, PNG or WebP only",
  );
  const bytes = Buffer.from(input.split(",")[1], "base64");
  requireValue(bytes.length <= portraitMaxBytes, "Image too large");
  let large, thumb;
  try {
    const image = sharp(bytes, {
      limitInputPixels: portraitMaxPixels,
      failOn: "warning",
    });
    const meta = await image.metadata();
    if (
      !input.startsWith("data:image/" + meta.format + ";") ||
      (meta.pages ?? 1) !== 1 ||
      Math.min(meta.width, meta.height) < portraitMinSide
    )
      throw Error();
    large = await image
      .rotate()
      .resize(800, 800, {
        fit: "cover",
        position: "attention",
        withoutEnlargement: true,
      })
      .webp({ quality: 86 })
      .toBuffer();
    thumb = await sharp(large)
      .resize(240, 240, { withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw new ProgramError(
      "تعذّرت قراءة الصورة. جرّب صورة أخرى. · Cannot read image. Try another one.",
    );
  }
  const [row] =
    await tx`insert into teaching_portraits(teacher,large,thumb) values(${teacher},${large},${thumb}) returning id`;
  return row.id;
}

async function reserve(tx: Tx, teacher: number, slug: string) {
  requireValue(
    slug.length >= 2 &&
      slug.length <= 96 &&
      /^[a-z0-9ء-ي]+(?:-[a-z0-9ء-ي]+)*$/.test(slug),
    "Invalid slug · استخدم حروفًا وأرقامًا وشرطات",
  );
  const [row] =
    await tx`insert into teaching_slugs(teacher,slug) values(${teacher},${slug})
 on conflict(slug) do update set teacher=excluded.teacher where teaching_slugs.teacher=excluded.teacher returning slug`;
  return !!row;
}
async function identity(tx: Tx, a: Actor, b: Body) {
  if (!a.admin) {
    requireValue(b.teacher === undefined, "Unauthorized");
    return profile(tx, a);
  }
  const [p] =
    await tx`select p.id,p.name,p.bio,p.status,(p.account_id is not null or exists(select from students u where u.id=p.student and u.active and u.email_verified_at is not null)) verified from teaching_profiles p join admins a on a.id=${a.admin} and a.active and a.role='super_admin' where p.id=${integer(b.teacher)} for share of p,a`;
  requireValue(p, "Unknown instructor or unauthorized");
  return p;
}
export async function publicAction(tx: Tx, a: Actor, b: Body) {
  const p = await identity(tx, a, b),
    teacher: number = p.id;
  if (b.action === "public.read") return workspace(tx, p, !!a.admin, b.page);
  await tx`insert into teaching_public(teacher) values(${teacher}) on conflict do nothing`;
  const [s] =
    await tx`select * from teaching_public where teacher=${teacher} for update`;
  requireValue(
    integer(b.version, 0) === s.version,
    "تغيّر الملف، حدّث الصفحة · Profile changed, reload the page",
  );
  const [last] =
    await tx`select id,status,portrait,content from teaching_bios where teacher=${teacher} order by id desc limit 1`;
  let event: string, detail: unknown;
  if (b.action === "public.save" || b.action === "public.submit") {
    requireValue(last?.status !== "pending", "قيد المراجعة · Already pending");
    const submit = b.action === "public.submit";
    const content = readBio(b.content, submit);
    const image = await portrait(tx, teacher, b.image, last?.portrait ?? null);
    const [next] =
      await tx`insert into teaching_bios(teacher,content,portrait,completion,status,submitted)
 values(${teacher},${tx.json(content)},${image},${completion(content, !!image)},${submit ? "pending" : "draft"},case when ${submit} then now() end) returning id,status`;
    event = b.action;
    detail = { before: last?.id ?? null, after: next.id, status: next.status };
  } else if (b.action === "public.review") {
    requireValue(
      a.admin && last?.status === "pending" && last.id === integer(b.revision),
      "Unauthorized or stale review",
    );
    const status = b.status;
    requireValue(
      status === "approved" || status === "changes" || status === "rejected",
      "Invalid decision",
    );
    const feedback = textValue(b.feedback ?? "", 1500);
    requireValue(
      status === "approved" || feedback,
      "أضف ملاحظات · Feedback required",
    );
    let slug = s.slug;
    if (status === "approved") {
      const data = readBio(last.content, true);
      if (!slug) {
        const base = slugBase(data.name) || "instructor";
        slug = base.length >= 2 ? base : base + "-" + teacher;
        for (let i = 1; !(await reserve(tx, teacher, slug)); i++)
          slug = base + "-" + teacher + (i > 1 ? "-" + i : "");
      }
      await tx`update teaching_public set published=${last.id},slug=${slug} where teacher=${teacher}`;
    }
    await tx`update teaching_bios set status=${status},feedback=${feedback},reviewed=now(),reviewer=${a.admin} where id=${last.id} and teacher=${teacher}`;
    event = "public." + status;
    detail = {
      revision: last.id,
      before: { status: last.status, published: s.published, slug: s.slug },
      after: {
        status,
        published: status === "approved" ? last.id : s.published,
        slug,
      },
    };
  } else {
    requireValue(a.admin && b.action === "public.settings", "Unauthorized");
    const slug = textValue(b.slug ?? "", 96).toLowerCase();
    requireValue(slug || !s.slug, "Slug required");
    if (slug && slug !== s.slug)
      requireValue(
        await reserve(tx, teacher, slug),
        "الرابط محجوز · Slug taken",
      );
    const next = { ...defaults, slug, priority: integer(b.priority, 0, 99999) };
    for (const k of flags) {
      const flag = b[k];
      requireValue(typeof flag === "boolean", "Invalid settings");
      next[k] = flag;
    }
    requireValue(
      !next.visible || s.published,
      "اعتمد الملف أولاً · Approve a revision first",
    );
    await tx`update teaching_public set slug=${slug || null},priority=${next.priority},visible=${next.visible},featured=${next.featured},founder=${next.founder},show_students=${next.show_students},show_links=${next.show_links} where teacher=${teacher}`;
    event = b.action;
    detail = {
      before: Object.fromEntries(Object.keys(next).map((k) => [k, s[k]])),
      after: next,
    };
  }
  await tx`update teaching_public set version=version+1,updated=clock_timestamp() where teacher=${teacher}`;
  await audit(tx, a, event, String(teacher), detail);
  return { version: s.version + 1 };
}

type Revision = {
  id: number;
  status: string;
  content: Bio;
  feedback: string | null;
  created: Date;
  reviewed: Date | null;
  submitted: Date | null;
  reviewer: number | null;
};
export async function getWorkspace(tx: Tx, a: Actor, b: Body) {
  return workspace(tx, await identity(tx, a, b), !!a.admin, b.page);
}
async function workspace(
  tx: Tx,
  p: Record<string, unknown>,
  admin: boolean,
  page: unknown,
) {
  const teacher = integer(p.id),
    offset = (integer(page || 1, 1, 100000) - 1) * 20;
  const [s] =
    await tx`select slug,priority,featured,founder,show_students,show_links,visible,version,published,
 exists(select from teaching_directory d where d.teacher=${teacher}) live from teaching_public where teacher=${teacher}`;
  const [latest] = await tx<
    Revision[]
  >`select id,status,content,feedback,submitted,reviewed,created,reviewer from teaching_bios where teacher=${teacher} order by id desc limit 1`;
  const [published] = await tx<
    Revision[]
  >`select id,status,content,feedback,submitted,reviewed,created,reviewer from teaching_bios where teacher=${teacher} and id=${s?.published ?? null}`;
  const photos =
    await tx`select b.id,p.large from teaching_bios b join teaching_portraits p on p.id=b.portrait where b.teacher=${teacher} and b.id in (${latest?.id ?? null},${published?.id ?? null})`;
  const photo = (id?: number) => {
    const data = photos.find((r) => r.id === id)?.large;
    return data ? "data:image/webp;base64," + data.toString("base64") : "";
  };
  const history = await tx<
    Revision[]
  >`select id,status,content,feedback,submitted,reviewed,created,reviewer from teaching_bios where teacher=${teacher} order by id desc limit 21 offset ${offset}`;
  const events = admin
    ? await tx`select actor,action,detail,created from teaching_audit where entity=${String(teacher)} and action like 'public.%' order by id desc limit 21 offset ${offset}`
    : [];
  const [stats] = s?.show_students
    ? await tx`select count(distinct e.student_id)::int students from teaching_listed_courses m join enrollments e on e.course_id=m.course and e.status in ('active','completed') and e.revoked_at is null where m.teacher=${teacher}`
    : [];
  const options: Options = { ...defaults };
  if (s)
    for (const k of Object.keys(defaults))
      Object.assign(options, { [k]: s[k] ?? "" });
  return {
    teacher,
    active: p.status === "active" && p.verified !== false,
    admin,
    version: Number(s?.version ?? 0),
    options,
    live: Boolean(s?.live),
    students: options.show_students ? Number(stats.students) : null,
    content: latest?.content ?? {
      ...readBio({}, false),
      name: String(p.name),
      about: String(p.bio ?? "").slice(0, 5000),
    },
    status: latest?.status ?? "none",
    revision: latest?.id,
    feedback: latest?.feedback,
    photo: photo(latest?.id),
    published: published?.content,
    publishedPhoto: photo(published?.id),
    history: history.slice(0, 20),
    events: events.slice(0, 20),
    hasNext: history.length > 20 || events.length > 20,
  };
}
export type Workspace = Awaited<ReturnType<typeof workspace>>;
