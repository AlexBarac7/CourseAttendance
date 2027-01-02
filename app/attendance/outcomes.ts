import type { Pool, PoolClient } from "pg";

export type MeetingOutcome = {
  meeting: string;
  group_id: string;
  student_id: string | null;
  matriculation_number: string | null;
  held: boolean;
  active: boolean;
  course_id: string;
  course: string;
  starts_at: Date;
  session_id: string;
  changed_at: Date | null;
  reconciliation?: string;
  status: "clarification" | "present" | "late" | "absent" | "unregistered" | "open" | "excused";
};

// A reopened meeting can have both a completed session and an active one.
export const sessionClosed = "s.closed_at is not null or s.expires_at<=now()";

// One result per meeting with a session. PostgreSQL keeps timestamp precision when deciding
// whether an excuse or a later instructor correction is the effective outcome.
export async function getStudentOutcomes(db: Pool | PoolClient, student: string, course?: string): Promise<MeetingOutcome[]> {
  return getOutcomes(db, { course, student });
}

export async function getOutcomes(
  db: Pool | PoolClient,
  scope: {
    course?: string;
    student?: string | null;
    matriculation?: string | null;
    period?: { start: string; end: string };
    group?: string;
    session?: string;
  },
) {
  const { course, student, matriculation, period, group, session } = scope;
  const { rows } = await db.query<MeetingOutcome>(
    `with sessions as (
      select m.id as meeting,m.course_id,c.name as course,m.starts_at,s.id as session_id,
        e.group_id,e.student_id,e.matriculation_number,
        m.starts_at<=now() and bool_or(${sessionClosed}) over(partition by m.id) as held,
        bool_or(not (${sessionClosed})) over(partition by m.id) as active,
        coalesce(o.status,r.status,h.status) as status,r.checked_in_at,
        o.version as reconciliation,
        s.manual_only or coalesce(e.joined_at>least(s.closed_at,s.expires_at),false) or x.session_id is not null as joined_later,
        coalesce(o.changed_at,greatest(h.changed_at,v.decided_at)) as changed_at,
        row_number() over(partition by m.id,e.student_id,e.matriculation_number order by (o.source_id is null or o.source_id=s.id) desc,
          coalesce(o.changed_at,greatest(h.changed_at,v.decided_at)) desc nulls last,
          r.checked_in_at asc nulls last,coalesce(r.status,h.status) is null,s.id) as position
      from private.attendance_members e
      join meetings m using(course_id,group_id)
      join courses c on c.id=m.course_id join attendance_sessions s on s.meeting_id=m.id
      left join private.offline_reconciliation o on o.meeting_id=m.id and not s.manual_only
        and exists(select 1 from private.offline_preparations where id=s.id) and
        (o.student_id=e.student_id or (o.student_id is null and e.student_id is null and o.matriculation_number=e.matriculation_number))
      left join attendance_records r on r.session_id=s.id and r.student_id=e.student_id
      left join private.pre_enrollment_sessions x on x.session_id=s.id and x.student_id=e.student_id
      left join lateral (select changed_at,status from private.attendance_corrections
        where session_id=s.id and reconciliation_version is null and (student_id=e.student_id or
          (student_id is null and e.student_id is null and matriculation_number=e.matriculation_number))
        order by changed_at desc,id desc limit 1) h on true
      left join lateral (select max(decided_at) as decided_at from private.attendance_reviews
        where session_id=s.id and student_id=e.student_id and outcome='confirm') v on true
      where ($1::uuid is null or e.student_id=$1) and ($2::uuid is null or m.course_id=$2)
        and ($3::text is null or e.matriculation_number=$3)
        and ($4::date is null or (m.starts_at at time zone 'Europe/Bucharest')::date between $4 and $5)
        and ($6::uuid is null or e.group_id=$6)
        and ($7::uuid is null or m.id=(select meeting_id from attendance_sessions where id=$7))
        and ($1::uuid is null or $6::uuid is not null or $7::uuid is not null or exists(select 1 from enrollments en
          where en.course_id=e.course_id and en.group_id=e.group_id and en.student_id=e.student_id))
    ), meetings_state as (
      select chosen.*, case when chosen.status is not null then chosen.status
        when chosen.active or exists (
          select 1 from private.offline_attempts a join private.offline_preparations p on p.id=a.session_id
          where p.meeting_id=chosen.meeting and a.student_id=chosen.student_id and a.outcome='pending'
        ) then 'open'
        when exists(select 1 from sessions other where other.meeting=chosen.meeting and other.student_id is not distinct from chosen.student_id
          and other.matriculation_number is not distinct from chosen.matriculation_number and not other.joined_later) then 'absent'
        else 'unregistered' end as effective_status
      from sessions chosen where position=1
    )
    select m.group_id,m.student_id,m.matriculation_number,m.held,m.active,m.meeting,m.course_id,m.course,m.starts_at,m.session_id,m.reconciliation,
      greatest(m.changed_at,e.decided_at) as changed_at,
      case when m.effective_status='absent' and e.decided_at is not null
        and (m.changed_at is null or e.decided_at>m.changed_at)
        then 'excused' else m.effective_status end as status
    from meetings_state m left join lateral (
      select max(decided_at) as decided_at from private.excuse_items
      where meeting_id=m.meeting and student_id=m.student_id and status='approved'
    ) e on true order by m.starts_at desc,m.meeting`, [student, course, matriculation, period?.start, period?.end, group, session],
  );
  return rows;
}
