-- Keep meeting decisions in the correction journal without overwriting either source.
alter table private.attendance_corrections
  drop constraint attendance_corrections_previous_status_check,
  add column reconciliation_version text,
  add constraint attendance_corrections_previous_status_check
    check (previous_status in ('unregistered','present','late','absent','clarification'));

create view private.offline_reconciliation as
with paired as (
  select s.id,s.meeting_id,s.opened_at
  from public.attendance_sessions s join private.offline_preparations p on p.id=s.id
  where not s.manual_only and exists (
    select 1 from public.attendance_sessions other join private.offline_preparations q on q.id=other.id
    where other.meeting_id=s.meeting_id and other.id<>s.id and not other.manual_only
  )
), sources as (
  select s.meeting_id,s.id,s.opened_at,e.student_id,e.matriculation_number,
    r.checked_in_at,coalesce(r.status,h.status) as status,
    greatest(h.changed_at,v.decided_at) as changed_at,
    greatest(h.changed_at,v.decided_at) is not null as manual,
    h.id as correction_id
  from paired s join public.meetings m on m.id=s.meeting_id
  join private.attendance_members e using(course_id,group_id)
  left join public.attendance_records r on r.session_id=s.id and r.student_id=e.student_id
  left join lateral (
    select id,status,changed_at from private.attendance_corrections
    where session_id=s.id and reconciliation_version is null and
      (student_id=e.student_id or (student_id is null and e.student_id is null and matriculation_number=e.matriculation_number))
    order by changed_at desc,id desc limit 1
  ) h on true
  left join lateral (
    select max(decided_at) as decided_at from private.attendance_reviews
    where session_id=s.id and student_id=e.student_id and outcome='confirm'
  ) v on true
), grouped as (
  select meeting_id,student_id,matriculation_number,
    jsonb_agg(jsonb_build_object('session',id,'opened',opened_at,'status',status,
      'checked',checked_in_at,'manual',manual,'change',correction_id,'at',changed_at) order by id) as evidence,
    count(distinct status) filter (where manual)>1
      or (bool_or(manual and status='absent') and bool_or(not manual and checked_in_at is not null))
      or (bool_or(manual and status='late') and bool_or(not manual and status='present')) as disputed,
    (array_agg(id order by changed_at desc nulls last,checked_in_at asc nulls last,status is null,id))[1] as source_id,
    (array_agg(status order by changed_at desc nulls last,checked_in_at asc nulls last,status is null,id))[1] as status,
    max(changed_at) as changed_at
  from sources group by meeting_id,student_id,matriculation_number
), versions as (
  select *,md5(evidence::text) as version from grouped
)
select g.meeting_id,g.student_id,g.matriculation_number,g.source_id,g.evidence,g.version,
  case when d.id is not null then d.status when g.disputed then 'clarification' else g.status end as status,
  coalesce(d.changed_at,g.changed_at) as changed_at,d.id as decision_id
from versions g
left join lateral (
  select c.id,c.status,c.changed_at from private.attendance_corrections c
  join paired s on s.id=c.session_id where s.meeting_id=g.meeting_id
    and c.reconciliation_version=g.version
    and (c.student_id=g.student_id or (c.student_id is null and g.student_id is null and c.matriculation_number=g.matriculation_number))
  order by c.id desc limit 1
) d on true;

revoke all on private.offline_reconciliation from public, anon, authenticated;
