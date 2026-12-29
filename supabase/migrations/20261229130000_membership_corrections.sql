-- D-071: NULL preserves legacy membership. Defaults apply only to new rows.
alter table public.enrollments add column joined_at timestamptz;
alter table public.enrollments alter column joined_at set default clock_timestamp();
alter table public.roster_entries add column joined_at timestamptz;
alter table public.roster_entries alter column joined_at set default clock_timestamp();

-- Evidence can establish that a membership began after a specific session
-- without establishing its exact start time.
create table private.pre_enrollment_sessions (
  session_id uuid references public.attendance_sessions on delete cascade,
  student_id uuid references public.account_roles(user_id) on delete cascade,
  primary key (session_id,student_id)
);

create view private.attendance_members as
select coalesce(r.course_id,e.course_id) as course_id, coalesce(r.group_id,e.group_id) as group_id,
  coalesce(r.student_id,e.student_id) as student_id, r.matriculation_number, r.full_name,
  case when r.course_id is null then e.joined_at
       when e.course_id is null then r.joined_at
       when r.joined_at is null or e.joined_at is null then null
       else least(r.joined_at,e.joined_at) end as joined_at
from public.roster_entries r full join public.enrollments e using(course_id,group_id,student_id);

alter table public.attendance_records drop constraint attendance_records_status_check,
  add constraint attendance_records_status_check check (status in ('present','late','absent'));

create table private.attendance_corrections (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.attendance_sessions on delete cascade,
  student_id uuid references public.account_roles(user_id),
  matriculation_number text,
  instructor_id uuid not null references public.account_roles(user_id),
  changed_at timestamptz not null default clock_timestamp(),
  previous_status text not null check (previous_status in ('unregistered','present','late','absent')),
  status text not null check (status in ('present','late','absent') and status <> previous_status),
  reason text not null check (reason in ('no_internet','technical','no_phone','other')),
  note text not null check (reason <> 'other' or length(trim(note)) > 0),
  check (student_id is not null or matriculation_number is not null)
);
create index correction_history on private.attendance_corrections(session_id,student_id,id);
alter table private.attendance_corrections enable row level security;
alter table private.pre_enrollment_sessions enable row level security;
revoke all on private.attendance_corrections, private.pre_enrollment_sessions, private.attendance_members
  from public, anon, authenticated;

-- An imported student can be corrected before an account exists. Transfer
-- the latest status in the same transaction that links their first account.
create function private.link_pending_corrections() returns trigger
language plpgsql set search_path = '' as $$
begin
  with linked as (
    update private.attendance_corrections c set student_id=new.student_id
    from public.attendance_sessions s join public.meetings m on m.id=s.meeting_id
    where c.session_id=s.id and c.student_id is null and c.matriculation_number=new.matriculation_number
      and m.course_id=new.course_id and m.group_id=new.group_id
    returning c.id,c.session_id,c.status
  )
  insert into public.attendance_records(session_id,student_id,status)
    select distinct on (session_id) session_id,new.student_id,status from linked order by session_id,id desc
    on conflict (session_id,student_id) do nothing;
  return new;
end;
$$;
revoke all on function private.link_pending_corrections() from public, anon, authenticated;
create trigger link_pending_corrections after update of student_id on public.roster_entries
  for each row when (old.student_id is null and new.student_id is not null)
  execute function private.link_pending_corrections();
