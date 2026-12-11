create table public.roster_entries (
  course_id uuid not null,
  group_id uuid not null,
  matriculation_number text not null check (char_length(matriculation_number) between 1 and 64 and matriculation_number = btrim(matriculation_number)
    and matriculation_number !~ '[[:cntrl:]]'),
  full_name text not null check (char_length(btrim(full_name)) between 1 and 200),
  email text not null check (
    char_length(email) <= 254 and email = lower(email) and email ~ '^[^@[:space:]]+@ulbsibiu[.]ro$'
  ),
  student_id uuid,
  student_role public.account_role not null default 'student' check (student_role = 'student'),
  primary key (course_id, matriculation_number),
  unique (course_id, email),
  unique (course_id, student_id),
  foreign key (course_id, group_id) references public.course_groups (course_id, id) on delete cascade,
  foreign key (student_id, student_role) references public.account_roles (user_id, role)
    on delete set null (student_id)
);

create index roster_entries_group_idx on public.roster_entries (course_id, group_id);
create index roster_entries_student_idx on public.roster_entries (student_id) where student_id is not null;

alter table public.roster_entries enable row level security;
revoke all on public.roster_entries from public, anon, authenticated;
grant select on public.roster_entries to authenticated;

create policy roster_entries_instructor_read on public.roster_entries for select to authenticated
  using (exists (
    select 1 from public.course_instructors as assignment
    where assignment.course_id = roster_entries.course_id
      and assignment.instructor_id = (select auth.uid())
  ));

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- Auth emails are private. The definer can match them only after checking the caller's course assignment.
create function private.import_course_roster(target_course uuid, entries jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  incoming record;
  target_group uuid;
  existing_group uuid;
  existing_email text;
  existing_student uuid;
  matching_students uuid[];
  matched_student uuid;
  planned jsonb := '[]'::jsonb;
begin
  if not exists (
    select 1 from public.course_instructors
    where course_id = target_course and instructor_id = (select auth.uid())
  ) then
    raise exception 'Course access denied' using errcode = '42501';
  end if;

  if entries is null or jsonb_typeof(entries) <> 'array' or jsonb_array_length(entries) not between 1 and 500 then
    raise exception 'Invalid roster length' using errcode = '22023';
  end if;

  -- Serialize imports for the same course so validation and writes use a consistent roster.
  perform 1 from public.courses where id = target_course for no key update;
  if not found then
    raise exception 'Course no longer exists' using errcode = '42501';
  end if;
  perform 1 from public.course_instructors
    where course_id = target_course and instructor_id = (select auth.uid()) for key share;
  if not found then
    raise exception 'Course access denied' using errcode = '42501';
  end if;

  for incoming in
    select * from jsonb_to_recordset(entries)
      as row_data(source_row integer, matriculation_number text, full_name text, email text, subgroup integer)
  loop
    if incoming.source_row is null or incoming.source_row < 1
      or incoming.matriculation_number is null or char_length(incoming.matriculation_number) not between 1 and 64
      or incoming.matriculation_number <> btrim(incoming.matriculation_number)
      or incoming.matriculation_number ~ '[[:cntrl:]]'
      or incoming.full_name is null or char_length(btrim(incoming.full_name)) not between 1 and 200
      or incoming.email is null or char_length(incoming.email) > 254 or incoming.email <> lower(incoming.email)
      or incoming.email !~ '^[^@[:space:]]+@ulbsibiu[.]ro$'
      or incoming.subgroup is null or incoming.subgroup not in (1, 2) then
      raise exception 'Invalid roster row' using errcode = '22023', detail = coalesce(incoming.source_row::text, '');
    end if;

    select id into target_group from public.course_groups
      where course_id = target_course and name = '31/' || incoming.subgroup::text;
    if not found then
      raise exception 'Group is missing for this course' using errcode = '22023', detail = incoming.source_row::text;
    end if;

    select group_id, email, student_id into existing_group, existing_email, existing_student
      from public.roster_entries
      where course_id = target_course and matriculation_number = incoming.matriculation_number;
    if (found and (existing_group <> target_group or existing_email <> incoming.email))
      or exists (
        select 1 from public.roster_entries
        where course_id = target_course and email = incoming.email
          and matriculation_number <> incoming.matriculation_number
      ) then
      raise exception 'Roster conflicts with an existing student' using errcode = '23505', detail = incoming.source_row::text;
    end if;

    select array_agg(u.id) into matching_students
    from auth.users as u
    join public.account_roles as role on role.user_id = u.id and role.role = 'student'
    where lower(u.email) = incoming.email and u.email_confirmed_at is not null
      and u.deleted_at is null and not u.is_sso_user;
    matched_student := case when cardinality(matching_students) = 1 then matching_students[1] end;
    if existing_student is not null and matched_student is not null and existing_student <> matched_student then
      raise exception 'Roster conflicts with the associated account' using errcode = '23505', detail = incoming.source_row::text;
    end if;
    matched_student := coalesce(existing_student, matched_student);
    if matched_student is not null and exists (
      select 1 from public.enrollments
      where course_id = target_course and student_id = matched_student and group_id <> target_group
    ) then
      raise exception 'The student already belongs to another group'
        using errcode = '23505', detail = incoming.source_row::text;
    end if;

    if exists (
      select 1 from jsonb_to_recordset(planned) as prior(matriculation_number text, email text)
      where prior.matriculation_number = incoming.matriculation_number or prior.email = incoming.email
    ) then
      raise exception 'Duplicate roster row' using errcode = '22023', detail = incoming.source_row::text;
    end if;

    planned := planned || jsonb_build_array(jsonb_build_object(
      'group_id', target_group, 'matriculation_number', incoming.matriculation_number,
      'full_name', btrim(incoming.full_name), 'email', incoming.email, 'student_id', matched_student
    ));
  end loop;

  with saved as (
    insert into public.roster_entries (course_id, group_id, matriculation_number, full_name, email, student_id)
    select target_course, group_id, matriculation_number, full_name, email, student_id
    from jsonb_to_recordset(planned) as entries(
      group_id uuid, matriculation_number text, full_name text, email text, student_id uuid
    )
    on conflict (course_id, matriculation_number) do update
      set full_name = excluded.full_name, student_id = excluded.student_id
    returning course_id, group_id, student_id
  )
  insert into public.enrollments (course_id, group_id, student_id)
  select course_id, group_id, student_id from saved where student_id is not null
  on conflict do nothing;
end;
$$;

create function public.import_course_roster(target_course uuid, entries jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.import_course_roster(target_course, entries);
$$;

revoke all on function private.import_course_roster(uuid, jsonb),
  public.import_course_roster(uuid, jsonb) from public, anon, authenticated;
grant execute on function private.import_course_roster(uuid, jsonb),
  public.import_course_roster(uuid, jsonb) to authenticated;
