import type { Pool } from "pg";
import { getOutcomes, sessionClosed } from "./outcomes";
import { rosterKey, outcomeVersion } from "./roster";
import { summarizeMeetings } from "./summary";

export type CourseReport = NonNullable<Awaited<ReturnType<typeof courseReport>>>;

type Period = { start: string; end: string };
type Member = { student_id: string | null; matriculation_number: string | null; name: string };
type Meeting = { id: string; starts_at: Date; held: boolean; active: boolean };

export async function courseReport(pool: Pool, instructor: string, course: string, period: Period) {
  const db = await pool.connect();
  try {
    await db.query("begin isolation level repeatable read read only");
    const { rows: [assignment] } = await db.query<{ name: string }>(
      `select c.name from courses c join course_instructors i on i.course_id=c.id
       where c.id=$1 and i.instructor_id=$2`, [course, instructor],
    );
    if (!assignment) {
      await db.query("rollback");
      return null;
    }
    if (period.start > period.end) throw new RangeError("Invalid report period");
    const { rows: terms } = await db.query<{ allowed: number; ended: boolean; exact: boolean; academic_year: string | null; semester: string | null }>(
      `select academic_year,semester,allowed_absences as allowed, ends_on < (now() at time zone 'Europe/Bucharest')::date as ended,
              starts_on=$2 and ends_on=$3 as exact
       from private.attendance_terms where course_id=$1 and starts_on<=$3 and ends_on>=$2`,
      [course, period.start, period.end],
    );
    const term = terms.length === 1 && terms[0].exact ? terms[0] : null;
    const { rows: groups } = await db.query<{ id: string; name: string }>(
      "select id,name from course_groups where course_id=$1 order by name,id", [course],
    );
    const { rows: members } = await db.query<Member & { group_id: string }>(
      `select group_id,student_id,matriculation_number,
              coalesce(full_name,'Student fără nume în listă') as name
       from private.attendance_members where course_id=$1 order by name,matriculation_number,student_id`, [course],
    );
    const { rows: meetings } = await db.query<Meeting & { group_id: string }>(
      `select m.group_id,m.id,m.starts_at,
              coalesce(bool_or(${sessionClosed}),false) as held,
              coalesce(bool_or(s.id is not null and not (${sessionClosed})),false) as active
       from meetings m left join attendance_sessions s on s.meeting_id=m.id
       where m.course_id=$1 and m.starts_at<=now()
         and (m.starts_at at time zone 'Europe/Bucharest')::date between $2 and $3
       group by m.id order by m.starts_at,m.id`, [course, period.start, period.end],
    );
    const outcomes = await getOutcomes(db, { course, period });

    const byStudent = Map.groupBy(outcomes, (row) => row.student_id);
    const pendingAccounts = Map.groupBy(byStudent.get(null) ?? [], (row) => row.matriculation_number);
    const report = {
      periodEnded: term?.ended ?? null,
      academicYear: term?.academic_year ?? null, semester: term?.semester ?? null,
      course: assignment.name, period, allowed: term?.allowed ?? null,
      groups: groups.map((group) => {
        const scheduled = meetings.filter((m) => m.group_id === group.id);
        const held = scheduled.filter((m) => m.held);
        const pending = scheduled.filter((m) => !m.held || m.active);
        const students = members.filter((m) => m.group_id === group.id).map((member) => {
          const results = member.student_id
            ? byStudent.get(member.student_id)
            : pendingAccounts.get(member.matriculation_number);
          const completed = (results ?? []).filter((row) => row.group_id === group.id && row.held);
          const entries = completed.map((row) => ({
            meeting: row.meeting, status: row.status, session: row.session_id,
            active: row.active, outcomeVersion: outcomeVersion(row),
            key: rosterKey(row.session_id, member.student_id, member.matriculation_number),
          }));
          const totals = summarizeMeetings(completed, term?.allowed ?? null, {
            held: held.length, incomplete: pending.length > 0,
          });
          return { name: member.name, studentId: member.student_id, matriculation: member.matriculation_number, entries, totals };
        });
        return { ...group, meetings: held, pending, students };
      }),
    };
    await db.query("commit");
    return report;
  } catch (error) {
    await db.query("rollback");
    throw error;
  } finally {
    db.release();
  }
}
