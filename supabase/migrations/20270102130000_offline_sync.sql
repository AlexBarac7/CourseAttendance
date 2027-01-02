create table private.offline_attempts (
  session_id uuid references private.offline_preparations on delete cascade,
  student_id uuid references public.account_roles(user_id) on delete cascade,
  submission_id uuid not null,
  received_at timestamptz not null,
  outcome text not null check (outcome in ('pending','accepted','rejected','invalid_code','stale_code','rate_limited')),
  code_classification text,
  matched_window bigint,
  primary key (session_id,student_id,submission_id)
);
create unique index offline_pending on private.offline_attempts(session_id,student_id) where outcome='pending';

create table private.offline_operations (
  session_id uuid references public.attendance_sessions on delete cascade,
  operation_id uuid not null,
  instructor_id uuid not null references public.account_roles(user_id),
  primary key(session_id,operation_id)
);

alter table private.offline_attempts enable row level security;
alter table private.offline_operations enable row level security;
revoke all on private.offline_attempts, private.offline_operations from public, anon, authenticated;

-- Manual recovery records the instructor's decision without asserting a projection interval.
alter table public.attendance_sessions drop constraint attendance_sessions_check,
  add column manual_only boolean not null default false,
  add constraint attendance_sessions_interval check (
    (not manual_only and expires_at > opened_at) or
    (manual_only and expires_at=opened_at and closed_at is not distinct from opened_at)
  );
