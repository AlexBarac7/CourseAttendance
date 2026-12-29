-- Only confirmed periods may supply an absence allowance. Course names are not unique.
create table private.attendance_terms (
  course_id uuid references public.courses on delete cascade,
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on),
  allowed_absences integer not null check (allowed_absences >= 0),
  primary key (course_id, starts_on)
);
alter table private.attendance_terms enable row level security;
revoke all on private.attendance_terms from public, anon, authenticated;
