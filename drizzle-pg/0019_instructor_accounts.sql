-- A teaching profile can use either a pre-existing student or its own login.
create table teaching_accounts (
  teacher integer primary key references teaching_profiles(id),
  phone text not null unique,
  faculty text not null,
  university text not null,
  password_hash text not null,
  password_salt text not null,
  email_verified_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  previous_student_id integer unique,
  last_login_at timestamptz,
  updated_at timestamptz not null default now()
);
--> statement-breakpoint
alter table teaching_profiles
  add column account_id integer references teaching_accounts(teacher),
  drop constraint teaching_profiles_check,
  add constraint teaching_profile_identity check (
    (account_id is null or (account_id=id and student is null))
    and (status <> 'active' or (accepted is not null and num_nonnulls(student,account_id)=1))
  );
--> statement-breakpoint
create table teaching_sessions (
  token_hash text primary key,
  teacher integer not null references teaching_accounts(teacher),
  expires_at timestamptz not null
);
--> statement-breakpoint
create index teaching_sessions_account on teaching_sessions(teacher);
--> statement-breakpoint
create table teaching_password_resets (
  teacher integer primary key references teaching_accounts(teacher),
  code_hash text not null,
  attempts integer not null default 0 check (attempts between 0 and 5),
  sent_at timestamptz not null default now(),
  expires_at timestamptz not null
);
