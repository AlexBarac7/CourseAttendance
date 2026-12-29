-- Local scoring fixtures only. There is no client write path.
create table private.synthetic_review_inputs (
  session_id uuid not null references public.attendance_sessions on delete cascade,
  student_id uuid not null references public.account_roles(user_id) on delete cascade,
  awaiting_sync boolean not null default false,
  classification text check (classification in
    ('unavailable', 'inside', 'uncertainNear', 'uncertainFar', 'campusFar', 'outside')),
  primary key (session_id, student_id)
);
alter table private.synthetic_review_inputs enable row level security;
revoke all on private.synthetic_review_inputs from public, anon, authenticated;
