create type public.account_role as enum ('student', 'instructor', 'secretariat', 'admin');

create table public.account_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role public.account_role not null,
  unique (user_id, role)
);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120)
);

create table public.course_groups (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  unique (course_id, id),
  unique (course_id, name)
);

create table public.course_instructors (
  course_id uuid not null references public.courses (id) on delete cascade,
  instructor_id uuid not null,
  role public.account_role generated always as ('instructor'::public.account_role) stored,
  primary key (course_id, instructor_id),
  foreign key (instructor_id, role) references public.account_roles (user_id, role) on delete cascade
);

create index course_instructors_instructor_idx on public.course_instructors (instructor_id);

create table public.enrollments (
  course_id uuid not null,
  group_id uuid not null,
  student_id uuid not null,
  role public.account_role generated always as ('student'::public.account_role) stored,
  primary key (course_id, group_id, student_id),
  foreign key (course_id, group_id) references public.course_groups (course_id, id) on delete cascade,
  foreign key (student_id, role) references public.account_roles (user_id, role) on delete cascade
);

create index enrollments_student_idx on public.enrollments (student_id);

create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null,
  group_id uuid not null,
  series_id uuid not null,
  starts_at timestamptz not null check (isfinite(starts_at)),
  foreign key (course_id, group_id) references public.course_groups (course_id, id) on delete cascade,
  unique (course_id, group_id, starts_at)
);

alter table public.account_roles enable row level security;
alter table public.courses enable row level security;
alter table public.course_groups enable row level security;
alter table public.course_instructors enable row level security;
alter table public.enrollments enable row level security;
alter table public.meetings enable row level security;

revoke all on public.account_roles, public.courses, public.course_groups,
  public.course_instructors, public.enrollments, public.meetings from public, anon, authenticated;
grant select on public.account_roles, public.courses, public.course_groups,
  public.course_instructors, public.enrollments, public.meetings to authenticated;
grant insert (name) on public.courses to authenticated;
grant insert (course_id, name) on public.course_groups to authenticated;
grant insert (course_id, instructor_id) on public.course_instructors to authenticated;
grant insert (course_id, group_id, series_id, starts_at), update (starts_at)
  on public.meetings to authenticated;

create policy account_role_read on public.account_roles for select to authenticated
  using (user_id = (select auth.uid()));

create policy instructor_assignment_read on public.course_instructors for select to authenticated
  using (
    instructor_id = (select auth.uid())
    or (select role from public.account_roles where user_id = (select auth.uid())) = 'admin'
  );
create policy instructor_assignment_create on public.course_instructors for insert to authenticated
  with check ((select role from public.account_roles where user_id = (select auth.uid())) = 'admin');

create policy enrollment_read on public.enrollments for select to authenticated
  using (
    student_id = (select auth.uid())
    or exists (
      select 1 from public.course_instructors as assignment
      where assignment.course_id = enrollments.course_id and assignment.instructor_id = (select auth.uid())
    )
  );

create policy course_read on public.courses for select to authenticated
  using (
    (select role from public.account_roles where user_id = (select auth.uid())) = 'admin'
    or exists (
      select 1 from public.course_instructors as assignment
      where assignment.course_id = courses.id and assignment.instructor_id = (select auth.uid())
    )
    or exists (
      select 1 from public.enrollments as enrollment
      where enrollment.course_id = courses.id and enrollment.student_id = (select auth.uid())
    )
  );
create policy course_create on public.courses for insert to authenticated
  with check ((select role from public.account_roles where user_id = (select auth.uid())) = 'admin');

create policy course_group_read on public.course_groups for select to authenticated
  using (
    (select role from public.account_roles where user_id = (select auth.uid())) = 'admin'
    or exists (
      select 1 from public.course_instructors as assignment
      where assignment.course_id = course_groups.course_id and assignment.instructor_id = (select auth.uid())
    )
    or exists (
      select 1 from public.enrollments as enrollment
      where enrollment.course_id = course_groups.course_id and enrollment.group_id = course_groups.id
        and enrollment.student_id = (select auth.uid())
    )
  );
create policy course_group_create on public.course_groups for insert to authenticated
  with check ((select role from public.account_roles where user_id = (select auth.uid())) = 'admin');

create policy meeting_read on public.meetings for select to authenticated
  using (
    exists (
      select 1 from public.course_instructors as assignment
      where assignment.course_id = meetings.course_id and assignment.instructor_id = (select auth.uid())
    )
    or exists (
      select 1 from public.enrollments as enrollment
      where enrollment.course_id = meetings.course_id and enrollment.group_id = meetings.group_id
        and enrollment.student_id = (select auth.uid())
    )
  );
create policy meeting_create on public.meetings for insert to authenticated
  with check (
    exists (
      select 1 from public.course_instructors as assignment
      where assignment.course_id = meetings.course_id and assignment.instructor_id = (select auth.uid())
    )
  );
create policy meeting_reschedule on public.meetings for update to authenticated
  using (
    exists (
      select 1 from public.course_instructors as assignment
      where assignment.course_id = meetings.course_id and assignment.instructor_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.course_instructors as assignment
      where assignment.course_id = meetings.course_id and assignment.instructor_id = (select auth.uid())
    )
  );

-- Use the lab's local wall clock for every occurrence, including across DST changes.
create function public.create_weekly_meetings(
  target_course uuid, target_group uuid, first_date date, last_date date, start_time time
)
returns table (id uuid, starts_at timestamptz)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_series uuid := gen_random_uuid();
begin
  if first_date is null or last_date is null or start_time is null
    or not isfinite(first_date) or not isfinite(last_date)
    or last_date - first_date not between 0 and 366 or start_time >= time '24:00' then
    raise exception 'Invalid weekly meeting range or time.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from generate_series(0, last_date - first_date, 7) as days(day_offset)
    where ((((first_date + days.day_offset) + start_time) at time zone 'Europe/Bucharest')
      at time zone 'Europe/Bucharest') <> (first_date + days.day_offset) + start_time
  ) then
    raise exception 'A weekly meeting falls in a skipped local hour.' using errcode = '22023';
  end if;

  return query
    insert into public.meetings as meeting (course_id, group_id, series_id, starts_at)
    select target_course, target_group, new_series,
      ((first_date + days.day_offset) + start_time) at time zone 'Europe/Bucharest'
    from generate_series(0, last_date - first_date, 7) as days(day_offset)
    returning meeting.id, meeting.starts_at;
end;
$$;

create function public.reschedule_meeting(
  target_course uuid, target_group uuid, target_meeting uuid, meeting_date date, start_time time
)
returns table (id uuid, starts_at timestamptz)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  local_start timestamp := meeting_date + start_time;
  actual_start timestamptz := local_start at time zone 'Europe/Bucharest';
begin
  if meeting_date is null or start_time is null or not isfinite(meeting_date)
    or start_time >= time '24:00' or (actual_start at time zone 'Europe/Bucharest') <> local_start then
    raise exception 'Invalid local meeting date or time.' using errcode = '22023';
  end if;

  return query
    update public.meetings as meeting set starts_at = actual_start
    where meeting.course_id = target_course and meeting.group_id = target_group and meeting.id = target_meeting
    returning meeting.id, meeting.starts_at;
end;
$$;

revoke all on function public.create_weekly_meetings(uuid, uuid, date, date, time),
  public.reschedule_meeting(uuid, uuid, uuid, date, time) from public, anon, authenticated;
grant execute on function public.create_weekly_meetings(uuid, uuid, date, date, time),
  public.reschedule_meeting(uuid, uuid, uuid, date, time) to authenticated;
