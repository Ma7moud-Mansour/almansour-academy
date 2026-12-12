-- No backfill. Active teaching membership does not imply consent to publish.
create table teaching_portraits (
  id serial primary key,
  teacher integer not null references teaching_profiles,
  large bytea not null,
  thumb bytea not null,
  unique (teacher,id)
);
create table teaching_bios (
  id serial primary key,
  teacher integer not null references teaching_profiles,
  content jsonb not null check (jsonb_typeof(content)='object'),
  portrait integer,
  completion smallint not null check (completion between 0 and 100),
  status text not null check (status in ('draft','pending','changes','approved','rejected')),
  created timestamptz not null default now(),
  submitted timestamptz,
  reviewed timestamptz,
  reviewer integer references admins,
  feedback text,
  unique (teacher,id),
  foreign key (teacher,portrait) references teaching_portraits(teacher,id),
  check ((status='draft')=(submitted is null)),
  check ((status in ('approved','changes','rejected'))=(reviewed is not null and reviewer is not null))
);
-- An audit event references the exact immutable text and portrait of each version.
create trigger teaching_portrait_history before update or delete on teaching_portraits
  for each row execute function teaching_immutable();
create trigger teaching_bio_history before delete or update of teacher,content,portrait,completion,created,submitted on teaching_bios
  for each row execute function teaching_immutable();
create trigger teaching_decision_history before update on teaching_bios
  for each row when (old.status <> 'pending') execute function teaching_immutable();
create unique index teaching_bios_pending on teaching_bios(teacher) where status='pending';
create table teaching_slugs (
  slug text primary key check(length(slug) between 2 and 96 and slug collate "C" ~ '^[a-z0-9ء-ي]+(-[a-z0-9ء-ي]+)*$'),
  teacher integer not null references teaching_profiles,
  unique(teacher,slug)
);
create table teaching_public (
  teacher integer primary key references teaching_profiles,
  slug text,
  published integer,
  visible boolean not null default false,
  featured boolean not null default false,
  founder boolean not null default false,
  show_students boolean not null default false,
  show_links boolean not null default false,
  priority integer not null default 100 check (priority between 0 and 99999),
  version integer not null default 0,
  created timestamptz not null default now(),
  updated timestamptz not null default now(),
  foreign key (teacher,slug) references teaching_slugs(teacher,slug),
  foreign key (teacher,published) references teaching_bios(teacher,id),
  check (published is null or slug is not null)
);
create index teaching_directory_order on teaching_public(featured desc,priority,teacher) where visible;
create index teaching_public_audit on teaching_audit(entity,id desc) where action like 'public.%';
--> statement-breakpoint
create view teaching_directory as
 select s.teacher,s.slug,s.featured,s.priority,s.founder,s.show_students,s.show_links,s.updated,b.content,b.portrait
 from teaching_public s join teaching_profiles p on p.id=s.teacher
 join teaching_bios b on b.teacher=s.teacher and b.id=s.published
 where s.visible and b.status='approved' and p.status='active'
 and (p.account_id is not null or exists(select from students u where u.id=p.student and u.active and u.email_verified_at is not null));
create view teaching_listed_courses as
 select m.course,m.teacher from teaching_courses m join courses c on c.id=m.course
 where m.selling and m.version>0 and c.published and c.status='published';
