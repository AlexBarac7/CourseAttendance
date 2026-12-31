create table private.excuse_requests (
  id uuid primary key,
  student_id uuid not null references public.account_roles(user_id) on delete cascade,
  course_id uuid not null references public.courses on delete cascade,
  version integer not null default 1 check (version > 0),
  notes text not null default '',
  file_ids uuid[] not null check (cardinality(file_ids) between 1 and 3),
  submission jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create table private.excuse_items (
  request_id uuid not null references private.excuse_requests on delete cascade,
  meeting_id uuid not null references public.meetings on delete cascade,
  student_id uuid not null references public.account_roles(user_id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  reason text,
  explanation text not null default '',
  decided_at timestamptz,
  primary key (request_id,meeting_id),
  check (status <> 'rejected' or (reason is not null and reason in ('unreadable','incomplete','date_mismatch','unsuitable','other'))),
  check (reason is distinct from 'other' or length(trim(explanation)) > 0)
);
create unique index excuse_one_active_request on private.excuse_items(student_id,meeting_id) where status <> 'cancelled';
create table private.excuse_files (
  id uuid primary key,
  student_id uuid not null references public.account_roles(user_id) on delete cascade,
  request_id uuid references private.excuse_requests on delete cascade,
  path text not null unique,
  name text not null,
  type text not null check (type in ('application/pdf','image/jpeg','image/png','image/heic')),
  size integer not null check (size > 0 and size <= 10485760),
  created_at timestamptz not null default clock_timestamp()
);
create table private.excuse_history (
  request_id uuid not null references private.excuse_requests on delete cascade,
  version integer not null,
  actor_id uuid references public.account_roles(user_id) on delete set null,
  at timestamptz not null default clock_timestamp(),
  action text not null,
  command jsonb not null,
  notes text not null,
  items jsonb not null,
  files jsonb not null,
  primary key (request_id,version)
);
alter table private.excuse_requests enable row level security;
alter table private.excuse_items enable row level security;
alter table private.excuse_files enable row level security;
alter table private.excuse_history enable row level security;
revoke all on private.excuse_requests,private.excuse_items,private.excuse_files,private.excuse_history from public,anon,authenticated;

-- Storage asks these functions about the authenticated user. Documents are immutable.
create function public.excuse_document_access(object_name text, writing boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.excuse_files f
    where f.path=object_name and (
      f.student_id=auth.uid() and (not writing or f.request_id is null)
      or not writing and exists (
        select 1 from private.excuse_requests r
        join public.course_instructors i on i.course_id=r.course_id
        where r.id=f.request_id and i.instructor_id=auth.uid()
      )
    )
  );
$$;
revoke all on function public.excuse_document_access(text,boolean) from public,anon;
grant execute on function public.excuse_document_access(text,boolean) to authenticated;

-- The CLI stack and managed Supabase provide Storage. Compose may omit it.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
    values ('absence-excuses','absence-excuses',false,10485760,
      array['application/pdf','image/jpeg','image/png','image/heic']);
    execute 'create policy excuse_document_insert on storage.objects for insert to authenticated
      with check (bucket_id=''absence-excuses'' and public.excuse_document_access(name,true))';
    execute 'create policy excuse_document_read on storage.objects for select to authenticated
      using (bucket_id=''absence-excuses'' and public.excuse_document_access(name,false))';
  end if;
end;
$$;
