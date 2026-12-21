create table public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings on delete cascade,
  opened_by uuid not null references public.account_roles(user_id),
  opened_at timestamptz not null,
  expires_at timestamptz not null check (expires_at > opened_at),
  closed_at timestamptz,
  secret bytea not null check (octet_length(secret) = 32)
);
create unique index attendance_open on public.attendance_sessions(meeting_id) where closed_at is null;
create index attendance_history on public.attendance_sessions(meeting_id, opened_at desc);

create table public.attendance_records (
  session_id uuid references public.attendance_sessions on delete cascade,
  student_id uuid references public.account_roles(user_id),
  checked_in_at timestamptz not null,
  status text not null check (status in ('present','late')),
  primary key (session_id,student_id)
);

create table private.attendance_limits (
  session_id uuid references public.attendance_sessions on delete cascade,
  student_id uuid references public.account_roles(user_id) on delete cascade,
  window_start timestamptz not null,
  attempts integer not null,
  primary key (session_id,student_id)
);

-- Writes and secret access are restricted to the database server connection.
alter table public.attendance_sessions enable row level security;
alter table public.attendance_records enable row level security;
alter table private.attendance_limits enable row level security;
revoke all on public.attendance_sessions, public.attendance_records, private.attendance_limits
  from public, anon, authenticated;
grant select (id,meeting_id,opened_at,expires_at,closed_at) on public.attendance_sessions to authenticated;
create policy attendance_visible on public.attendance_sessions for select to authenticated using (
  exists (select 1 from public.meetings m where m.id = meeting_id and (
    exists (select 1 from public.course_instructors i where i.course_id=m.course_id and i.instructor_id=auth.uid())
    or exists (select 1 from public.enrollments e where e.group_id=m.group_id and e.student_id=auth.uid())
  ))
);
