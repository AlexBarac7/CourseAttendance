create table private.offline_preparations (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings on delete cascade,
  instructor_id uuid not null references public.account_roles(user_id) on delete cascade,
  device_id uuid not null,
  secret bytea not null check (octet_length(secret) = 32),
  unique (meeting_id, instructor_id, device_id)
);

alter table private.offline_preparations enable row level security;
revoke all on private.offline_preparations from public, anon, authenticated;
