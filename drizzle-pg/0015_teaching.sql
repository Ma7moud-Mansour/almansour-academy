create table teaching_profiles(
 id serial primary key, email text unique not null, student int unique references students,
 name text not null, bio text, destination text check(destination ~ '^[0-9]{4}$'),
 status text not null default 'invited' check(status in ('invited','active','suspended','deactivated')),
 can_edit boolean not null default true, digest text unique, expires timestamptz,
 accepted timestamptz, agreement text, check(status!='active' or (student is not null and accepted is not null))
);
create table teaching_terms(
 id serial primary key, teacher int not null references teaching_profiles, rate int not null check(rate between 0 and 10000),
 shared boolean not null, referral text not null check(referral in ('shared','teacher','platform')), budget int not null check(budget>=0), notice text not null, creator int not null references admins,
 starts timestamptz not null default clock_timestamp(), unique(teacher,starts)
);
create table teaching_courses(
 course int primary key references courses, teacher int not null references teaching_profiles, version int not null default 0,
 selling boolean not null default false
);
create index teaching_owner on teaching_courses(teacher);
create table teaching_requests(
 id serial primary key, course int not null references teaching_courses, version int not null,
 kind text not null check(kind in ('content','price','promo')), proposal jsonb not null, previous jsonb not null,
 status text not null check(status in ('draft','pending','approved','rejected','changes','cancelled')),
 reason text not null, feedback text, reviewer int references admins, created timestamptz not null default now(), reviewed timestamptz
);
create unique index teaching_queue on teaching_requests(course,kind) where status in ('pending','draft');
create table teaching_promos(
 code text primary key check(code ~ '^EM[A-Z0-9]{3,24}$'), request int unique not null references teaching_requests,
 course int not null references teaching_courses, fixed boolean not null, minimum int not null check(minimum>=0), personal int not null check(personal>0), discount int not null check(discount>0 and (fixed or discount<10000)),
 starts timestamptz not null, ends timestamptz not null check(ends>starts), cap int not null check(cap>0),
 funding text not null check(funding in ('shared','platform','teacher')), enabled boolean not null default true
);
create table teaching_sales(
 receipt int primary key references campus_orders, course int not null references teaching_courses, terms int not null references teaching_terms,
 version int not null, gross int not null, promo text references teaching_promos,
 funding text not null, referral text not null, created timestamptz not null default now()
);
create index teaching_redemptions on teaching_sales(promo);
create index teaching_course_sales on teaching_sales(course);
create table teaching_fees(
 id serial primary key, receipt int not null references teaching_sales, amount int not null,
 reference text unique not null, creator int not null references admins, created timestamptz not null default now()
);
create index teaching_receipt_fees on teaching_fees(receipt);
create table teaching_expenses(
 id serial primary key, period text not null, category text not null, description text not null, amount int not null check(amount>0),
 reference text unique not null, paid date not null, creator int not null references admins, approver int references admins,
 scope text not null check(scope in ('global','teacher','course','platform')), teacher int references teaching_profiles, course int references teaching_courses,
 check((scope='teacher')=(teacher is not null) and (scope='course')=(course is not null)), void boolean not null default false
);
create index teaching_cost_month on teaching_expenses(period);
create table teaching_closings(
 period text primary key, digest text not null, creator int not null references admins, created timestamptz not null default now(),
 overhead bigint not null check(overhead>=0)
);
create table teaching_lines(
 period text references teaching_closings, receipt int references teaching_sales, teacher int not null references teaching_profiles,
 cash bigint not null, fees bigint not null, ambassador bigint not null, expenses bigint not null, commission bigint not null,
 subsidy bigint not null, referral_shift bigint not null, earnings bigint not null, loss bigint not null,
 allocations jsonb not null, primary key(period,receipt),
 check(cash=fees+ambassador+expenses+commission-subsidy-referral_shift+earnings-loss)
);
create index teaching_history on teaching_lines(receipt);
create index teaching_statement on teaching_lines(teacher,period);
create table teaching_payouts(
 id serial primary key, teacher int not null references teaching_profiles, period text not null references teaching_closings,
 amount bigint not null check(amount>0), destination text not null, creator int not null references admins,
 status text not null default 'reserved' check(status in ('reserved','paid','failed','cancelled','reversed')),
 reference text unique, created timestamptz not null default now(), updated timestamptz not null default now(),
 check(status not in ('paid','reversed') or reference is not null)
);
create index teaching_payments on teaching_payouts(teacher,period);
create table teaching_audit(
 id serial primary key, actor text not null, action text not null, entity text not null, detail jsonb not null, created timestamptz not null default now()
);
create table teaching_mfa(admin int references admins on delete cascade, step bigint not null, primary key(admin,step));
create function teaching_immutable() returns trigger language plpgsql as $$
begin raise exception 'Immutable record' using errcode='23514'; end $$;
do $$ declare n text;
begin foreach n in array array['terms','sales','fees','closings','lines','audit'] loop
 execute format('create trigger immutable before update or delete on teaching_%I for each row execute function teaching_immutable()',n);
end loop; end $$;
--> statement-breakpoint
create function teaching_guard() returns trigger language plpgsql as $$
declare old_course int; new_course int;
begin
 if current_setting('teaching.review',true)='approved' then return new; end if;
 if tg_table_name='courses' then old_course:=old.id;
 elsif tg_table_name='course_modules' then old_course:=old.course_id; new_course:=new.course_id;
 else
  select course_id into old_course from course_modules where id=old.module_id;
  select course_id into new_course from course_modules where id=new.module_id;
 end if;
 if exists(select from teaching_courses where course in (old_course,new_course)) then
   raise exception 'Review required' using errcode='23514';
 end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
create trigger reviewed_course before update or delete on courses for each row execute function teaching_guard();
create trigger reviewed_module before insert or update or delete on course_modules for each row execute function teaching_guard();
create trigger reviewed_lesson before insert or update or delete on lessons for each row execute function teaching_guard();
create function teaching_admin_guard() returns trigger language plpgsql as $$
begin
 if old.role='super_admin' and old.active and (tg_op='DELETE' or not new.active or new.role!='super_admin') then
  perform id from admins where role='super_admin' and active and id<>old.id for update;
  if not found then raise exception 'Last owner' using errcode='23514'; end if;
 end if;
 if tg_op='UPDATE' and (old.role<>new.role or old.active<>new.active or old.password_hash<>new.password_hash) then
  delete from admin_sessions where admin_id=old.id;
 end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
create trigger protect_owner before update or delete on admins for each row execute function teaching_admin_guard();
--> statement-breakpoint
create view teaching_report as
select t.receipt,t.course,c.title,m.teacher,t.version,t.terms,t.gross,o.due,o.refunded,o.due-o.refunded as net,
t.gross-o.due as discount,o.discount as promo_discount,o.promo_code,o.rate as referral_rate,o.ambassador_id,
o.commission original_commission,o.commission-round(o.commission::numeric*o.refunded/nullif(o.due,0))::int ambassador,r.rate,t.funding,t.referral,r.shared,
o.verified,to_char(o.verified at time zone 'Africa/Cairo','YYYY-MM') period,o.student_id,o.status,
(select sum(f.amount)::int from teaching_fees f where f.receipt=t.receipt) fees,
l.earnings,l.expenses,l.profit,l.settled_cash
from teaching_sales t join teaching_terms r on r.id=t.terms join teaching_courses m on m.course=t.course
join courses c on c.id=t.course join campus_orders o on o.id=t.receipt
left join lateral (select sum(earnings)::bigint earnings,sum(expenses)::bigint expenses,
sum(commission-subsidy-referral_shift-loss)::bigint profit,sum(cash)::bigint settled_cash
from teaching_lines where receipt=t.receipt) l on true where o.verified is not null;
create view teaching_wallet as
with entries as (
select teacher,period,sum(earnings)::bigint finalized from teaching_lines group by teacher,period
), transfers as (
select teacher,period,coalesce(sum(amount) filter(where status='paid'),0)::bigint paid,
coalesce(sum(amount) filter(where status='reserved'),0)::bigint reserved from teaching_payouts group by teacher,period
)
select e.*,coalesce(paid,0) paid,coalesce(reserved,0) reserved,finalized-coalesce(paid,0)-coalesce(reserved,0) balance
from entries e left join transfers using(teacher,period);
create function teaching_namespace() returns trigger language plpgsql as $$
begin
 perform pg_advisory_xact_lock(hashtext(new.code));
 if exists(select from teaching_promos where code=new.code) then raise exception 'Duplicate promo' using errcode='23505'; end if;
 return new;
end $$;
create trigger unique_teaching_code before insert or update of code on campus_profiles for each row execute function teaching_namespace();
--> statement-breakpoint
-- Permit only the state transitions exposed by the services. Economic inputs stay fixed.
create function teaching_lock_history() returns trigger language plpgsql as $$
begin
 if tg_op='DELETE' then raise exception 'Retain history' using errcode='23514'; end if;
 if tg_table_name='teaching_requests' then
  if (to_jsonb(old)-array['status','reviewer','feedback','reviewed'])=(to_jsonb(new)-array['status','reviewer','feedback','reviewed'])
    and ((old.status='pending' and new.status in ('approved','changes','rejected','cancelled')) or (old.status='draft' and new.status='cancelled')) then return new; end if;
 elsif tg_table_name='teaching_expenses' then
  if old.approver is null and (to_jsonb(old)-array['approver','void'])=(to_jsonb(new)-array['approver','void'])
   and not exists(select from teaching_closings where period>=old.period) then return new; end if;
 elsif tg_table_name='teaching_payouts' then
  if (to_jsonb(old)-array['status','reference','updated'])=(to_jsonb(new)-array['status','reference','updated'])
    and ((old.status='reserved' and new.status in ('paid','failed','cancelled')) or (old.status='paid' and new.status='reversed' and old.reference=new.reference)) then return new; end if;
 elsif tg_table_name='teaching_courses' then
  if new.course=old.course and new.teacher=old.teacher and new.version>=old.version then return new; end if;
 elsif tg_table_name='teaching_promos' then
  if to_jsonb(old)-'enabled'=to_jsonb(new)-'enabled' then return new; end if;
 end if;
 raise exception 'Historical data is locked' using errcode='23514';
end $$;
do $$ declare n text;
begin foreach n in array array['requests','expenses','payouts','courses','promos'] loop
 execute format('create trigger retain_history before update or delete on teaching_%I for each row execute function teaching_lock_history()',n);
end loop; end $$;
create function teaching_lock_receipt() returns trigger language plpgsql as $$
begin
 if exists(select from teaching_sales where receipt=old.id) and (
  row(new.student_id,new.course_id,new.base,new.due,new.discount,new.promo_code,new.ambassador_id,new.semester_id)
  is distinct from row(old.student_id,old.course_id,old.base,old.due,old.discount,old.promo_code,old.ambassador_id,old.semester_id)
  or (old.verified is not null and row(new.verified,new.reference,new.rate,new.commission) is distinct from row(old.verified,old.reference,old.rate,old.commission))
  or new.refunded<old.refunded) then raise exception 'Immutable receipt' using errcode='23514'; end if;
 return new;
end $$;
create trigger protect_teaching_receipt before update on campus_orders for each row execute function teaching_lock_receipt();
create index teaching_course_request on teaching_requests(course,created);
create index teaching_capture_date on campus_orders(verified) where verified is not null;
