create table private.attendance_reviews (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.attendance_sessions on delete cascade,
  student_id uuid not null references public.account_roles(user_id),
  instructor_id uuid not null references public.account_roles(user_id),
  decided_at timestamptz not null default clock_timestamp(),
  outcome text not null check (outcome in ('confirm','dismiss','defer')),
  reason text not null check (outcome = 'defer' or length(trim(reason)) > 0),
  note text not null,
  snapshot jsonb not null,
  false_positives text[] not null check (outcome = 'dismiss' or cardinality(false_positives) = 0),
  previous_status text,
  resulting_status text
);
create index attendance_review_history on private.attendance_reviews(session_id, student_id, id);
alter table private.attendance_reviews enable row level security;
revoke all on private.attendance_reviews from public, anon, authenticated;

-- Keep the original check-in time, even if an explicit review changes its status.
alter table public.attendance_records
  drop constraint attendance_records_status_check,
  alter column checked_in_at drop not null,
  add constraint attendance_records_status_check check (
    status = 'absent' or (status in ('present','late') and checked_in_at is not null)
  );
