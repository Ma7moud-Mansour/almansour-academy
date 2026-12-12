-- A short-lived verifier only. No invitation, password or contact data is stored here.
create table teaching_invite_codes (
  teacher integer primary key references teaching_profiles(id) on delete cascade,
  invitation_digest text not null,
  code_hash text not null,
  attempts integer not null default 0 check (attempts between 0 and 5),
  sent_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null
);
