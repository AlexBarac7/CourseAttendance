create table private.attendance_attempts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.attendance_sessions (id) on delete cascade,
  student_id uuid not null,
  role public.account_role generated always as ('student'::public.account_role) stored,
  received_at timestamptz not null default clock_timestamp(),
  outcome text not null,
  code_classification text,
  matched_window bigint,
  foreign key (student_id, role) references public.account_roles (user_id, role),
  -- CHECK alone accepts UNKNOWN when a required classification is missing.
  constraint attendance_attempt_result check ((
    (outcome = 'accepted' and code_classification in ('current', 'previous', 'next')
      and matched_window is not null)
    or (outcome = 'stale_code' and code_classification = 'stale' and matched_window is not null)
    or (outcome = 'invalid_code' and code_classification = 'invalid' and matched_window is null)
    or (outcome in ('duplicate', 'session_closed', 'session_expired', 'rate_limited')
      and code_classification is null and matched_window is null)
  ) is true)
);

create index attendance_attempts_timeline_idx
  on private.attendance_attempts (session_id, student_id, received_at);
create index attendance_sessions_retention_idx
  on public.attendance_sessions ((coalesce(closed_at, expires_at)));

alter table private.attendance_attempts enable row level security;
revoke all on private.attendance_attempts from public, anon, authenticated;
