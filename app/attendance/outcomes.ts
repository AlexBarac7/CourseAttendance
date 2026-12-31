import type { Pool, PoolClient } from "pg";

export type MeetingOutcome = {
  meeting: string;
  course_id: string;
  course: string;
  starts_at: Date;
  session_id: string;
  changed_at: Date | null;
  status: "present" | "late" | "absent" | "unregistered" | "open" | "excused";
};

// One result per held meeting. PostgreSQL keeps timestamp precision when deciding
// whether an excuse or a later instructor correction is the effective outcome.
export async function getStudentOutcomes(db: Pool | PoolClient, student: string, course?: string): Promise<MeetingOutcome[]> {
  const { rows } = await db.query<MeetingOutcome>(
    `with sessions as (
      select m.id as meeting,m.course_id,c.name as course,m.starts_at,s.id as session_id,
        s.closed_at is null and s.expires_at>now() as active,
        r.status,r.checked_in_at,
        coalesce(e.joined_at>least(s.closed_at,s.expires_at),false) or x.session_id is not null as joined_later,
        greatest(h.changed_at,v.decided_at) as changed_at,
        row_number() over(partition by m.id order by greatest(h.changed_at,v.decided_at) desc nulls last,
          r.checked_in_at asc nulls last,r.status is null,s.id) as position
      from enrollments e0 join private.attendance_members e using(course_id,group_id,student_id)
      join meetings m using(course_id,group_id)
      join courses c on c.id=m.course_id join attendance_sessions s on s.meeting_id=m.id
      left join attendance_records r on r.session_id=s.id and r.student_id=e.student_id
      left join private.pre_enrollment_sessions x on x.session_id=s.id and x.student_id=e.student_id
      left join lateral (select max(changed_at) as changed_at from private.attendance_corrections
        where session_id=s.id and student_id=e.student_id) h on true
      left join lateral (select max(decided_at) as decided_at from private.attendance_reviews
        where session_id=s.id and student_id=e.student_id and outcome='confirm') v on true
      where e.student_id=$1 and ($2::uuid is null or m.course_id=$2)
    ), meetings_state as (
      select chosen.*, case when chosen.status is not null then chosen.status
        when exists(select 1 from sessions other where other.meeting=chosen.meeting and other.active) then 'open'
        when exists(select 1 from sessions other where other.meeting=chosen.meeting and not other.joined_later) then 'absent'
        else 'unregistered' end as effective_status
      from sessions chosen where position=1
    )
    select m.meeting,m.course_id,m.course,m.starts_at,m.session_id,
      greatest(m.changed_at,e.decided_at) as changed_at,
      case when m.effective_status='absent' and e.decided_at is not null
        and (m.changed_at is null or e.decided_at>m.changed_at)
        then 'excused' else m.effective_status end as status
    from meetings_state m left join lateral (
      select max(decided_at) as decided_at from private.excuse_items
      where meeting_id=m.meeting and student_id=$1 and status='approved'
    ) e on true order by m.starts_at desc,m.meeting`, [student, course ?? null],
  );
  return rows;
}
