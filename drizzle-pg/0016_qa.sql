alter table teaching_payouts add column request_key uuid unique;
create table teaching_cost_reversals(
 expense int primary key references teaching_expenses, actor int not null references admins,
 reason text not null check(length(trim(reason))>0), created timestamptz not null default now()
);
create trigger retain_history before update or delete on teaching_cost_reversals for each row execute function teaching_lock_history();
create view teaching_open_costs as select e.* from teaching_expenses e where not void
 and not exists(select from teaching_cost_reversals where expense=e.id);

-- Serialize curriculum and progress changes for affected enrollments only.
create function refresh_completion(cid int, sid int default null) returns void language plpgsql as $$
begin
 if cid is null then return; end if;
 perform id from enrollments where course_id=cid and (sid is null or student_id=sid)
  and status in ('active','completed') order by id for update;
 with visible as (
 select l.id from lessons l join course_modules m on m.id=l.module_id where m.course_id=cid and l.published and m.published
 ), totals as (
 select e.id, (select count(*) from visible) total, count(v.id) done
 from enrollments e left join lesson_progress p on p.student_id=e.student_id and p.completed
 left join visible v on v.id=p.lesson_id
 where e.course_id=cid and (sid is null or e.student_id=sid) and e.status in ('active','completed') group by e.id
 ), stats as (
 select id,coalesce(round(100.0*done/nullif(total,0)),0) pct,total>0 and total=done finished from totals
 )
 update enrollments e set progress_percent=pct,status=case when finished then 'completed' else 'active' end::enrollment_status,
 completed_at=case when finished then coalesce(completed_at,now()) end, updated_at=now()
 from stats where stats.id=e.id and (e.progress_percent<>pct or (e.status='completed')<>finished);
end $$;
create function curriculum_changed() returns trigger language plpgsql as $$
declare a int; b int;
begin
 if tg_table_name='lessons' then
   select course_id into a from course_modules where id=old.module_id;
   select course_id into b from course_modules where id=new.module_id;
 else a:=old.course_id; b:=new.course_id; end if;
 perform refresh_completion(a);
 if b is distinct from a then perform refresh_completion(b); end if;
 return null;
end $$;
create trigger lesson_completion after insert or delete or update of published,module_id on lessons for each row execute function curriculum_changed();
create trigger module_completion after delete or update of published,course_id on course_modules for each row execute function curriculum_changed();
select refresh_completion(course_id) from (select distinct course_id from enrollments) ids;

-- The assessment itself is the immutable question version from the first start.
create function protect_quiz() returns trigger language plpgsql as $$
declare parent_id int; state quizzes%rowtype;
begin
 if tg_table_name='quizzes' then parent_id:=old.id;
 elsif tg_table_name='quiz_options' then
   if tg_op='UPDATE' and old.question_id<>new.question_id then raise check_violation; end if;
   select quiz_id into parent_id from quiz_questions where id=coalesce(old.question_id,new.question_id);
 else
   if tg_op='UPDATE' and old.quiz_id<>new.quiz_id then raise check_violation; end if;
   parent_id:=coalesce(old.quiz_id,new.quiz_id);
 end if;
 select * into state from quizzes where id=parent_id for update;
 if tg_table_name='quiz_attempts' then
   if state.status<>'published' or state.available_until<=clock_timestamp() or state.available_from>clock_timestamp()
    or not exists(select from quiz_questions where quiz_id=parent_id)
    then raise check_violation using message='Assessment unavailable'; end if;
 elsif exists(select from quiz_attempts where quiz_id=parent_id)
    or (tg_table_name='quiz_questions' and tg_op='DELETE' and state.status='published'
        and not exists(select from quiz_questions where quiz_id=parent_id and id<>old.id))
 then raise check_violation using message='Create a new assessment version'; end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
create trigger guard_version before insert or update or delete on quiz_questions for each row execute function protect_quiz();
create trigger guard_version before insert or update or delete on quiz_options for each row execute function protect_quiz();
create trigger guard_version before insert on quiz_attempts for each row execute function protect_quiz();
create trigger guard_version before delete on quizzes for each row execute function protect_quiz();

-- The assessment itself is the immutable question version from the first start.
create function protect_assignment() returns trigger language plpgsql as $$
declare parent_id int; state assignments%rowtype;
begin
 if tg_table_name='assignments' then parent_id:=old.id;
 elsif tg_table_name='assignment_options' then
   if tg_op='UPDATE' and old.question_id<>new.question_id then raise check_violation; end if;
   select assignment_id into parent_id from assignment_questions where id=coalesce(old.question_id,new.question_id);
 else
   if tg_op='UPDATE' and old.assignment_id<>new.assignment_id then raise check_violation; end if;
   parent_id:=coalesce(old.assignment_id,new.assignment_id);
 end if;
 select * into state from assignments where id=parent_id for update;
 if tg_table_name='assignment_attempts' then
   if state.status<>'published' or state.available_until<=clock_timestamp() or state.available_from>clock_timestamp()
    or not exists(select from assignment_questions where assignment_id=parent_id)
    then raise check_violation using message='Assessment unavailable'; end if;
 elsif exists(select from assignment_attempts where assignment_id=parent_id)
    or (tg_table_name='assignment_questions' and tg_op='DELETE' and state.status='published'
        and not exists(select from assignment_questions where assignment_id=parent_id and id<>old.id))
 then raise check_violation using message='Create a new assessment version'; end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
create trigger guard_version before insert or update or delete on assignment_questions for each row execute function protect_assignment();
create trigger guard_version before insert or update or delete on assignment_options for each row execute function protect_assignment();
create trigger guard_version before insert on assignment_attempts for each row execute function protect_assignment();
create trigger guard_version before delete on assignments for each row execute function protect_assignment();
