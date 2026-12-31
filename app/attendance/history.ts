import type { PoolClient } from "pg";
import type { Correction, Status } from "./correction";
import { sessionEvaluators } from "./review";
import type { roster } from "./roster";
import { getStudentOutcomes } from "./outcomes";
import { summarizeAttendance } from "./summary";

// Shared by the two histories. Keep PostgreSQL timestamp precision when ordering
// corrections across sessions. A dismissal or deferral never changes attendance.
export const meetingResult = `row_number() over (
  partition by m.id
  order by greatest(h.last_change, v.decided_at) desc nulls last,
           r.checked_in_at asc nulls last, r.status is null, s.id
) = 1 as in_history`;

type Session = {
  in_history: boolean;
  id: string;
  meeting: string;
  starts_at: Date;
  opened_at: Date;
  active: boolean;
  status: Status | null;
  checked_in_at: Date | null;
  joined_later: boolean;
  corrections: Correction[];
};

type Scope = { course_id: string; group_id: string; course: string; group: string; starts_at: Date };

export async function instructorHistory(
  db: PoolClient,
  scope: Scope,
  person: Awaited<ReturnType<typeof roster>>[number],
  enabled: boolean,
) {
  const { rows: terms } = await db.query<{ start: string; end: string; allowed: number }>(
    `select starts_on::text as start, ends_on::text as end, allowed_absences as allowed
     from private.attendance_terms where course_id=$1
     and ($2::timestamptz at time zone 'Europe/Bucharest')::date between starts_on and ends_on`,
    [scope.course_id, scope.starts_at],
  );
  // An ambiguous term must not produce an academic warning.
  const limit = terms.length === 1 ? terms[0] : null;
  const { rows } = await db.query<Session>(
    `select s.id,m.id as meeting,m.starts_at,s.opened_at,${meetingResult},
       s.closed_at is null and s.expires_at>now() as active,
       r.status,r.checked_in_at,
       (coalesce($5::timestamptz>least(s.closed_at,s.expires_at),false) or x.session_id is not null) as joined_later,
       coalesce(h.changes,'[]'::jsonb) as corrections
     from meetings m join attendance_sessions s on s.meeting_id=m.id
     left join attendance_records r on r.session_id=s.id and r.student_id=$3
     left join private.pre_enrollment_sessions x on x.session_id=s.id and x.student_id=$3
     left join lateral (
       select max(changed_at) as last_change, jsonb_agg(jsonb_build_object('previous',previous_status,'status',status,'reason',reason,
         'note',note,'at',changed_at) order by id) as changes
       from private.attendance_corrections a where a.session_id=s.id and
         (a.student_id=$3 or ($3::uuid is null and a.student_id is null and a.matriculation_number=$4))
     ) h on true
     left join lateral (
       select max(decided_at) as decided_at from private.attendance_reviews
       where session_id=s.id and student_id=$3 and outcome='confirm'
     ) v on true
     where m.course_id=$1 and m.group_id=$2 and
       ($6::date is null or (m.starts_at at time zone 'Europe/Bucharest')::date between $6 and $7::date)
     order by m.starts_at desc,m.id,s.opened_at desc,s.id`,
    [
      scope.course_id,
      scope.group_id,
      person.student_id,
      person.matriculation_number,
      person.joined_at,
      limit?.start,
      limit?.end,
    ],
  );
  const evaluate =
    enabled && person.student_id
      ? await sessionEvaluators(
          db,
          rows.map((r) => r.id),
        )
      : null;
  function session(row: Session) {
    const recorded = row.status ?? row.corrections.at(-1)?.status;
    const status: Status | "open" | "unregistered" =
      recorded ?? (row.active ? "open" : row.joined_later ? "unregistered" : "absent");
    const review =
      evaluate && person.student_id && status !== "unregistered"
        ? evaluate(row.id).evaluate(person.student_id, "")
        : null;
    return {
      id: row.id,
      opened: row.opened_at.toISOString(),
      checked: row.checked_in_at?.toISOString(),
      status,
      implicitAbsence: !recorded && status === "absent",
      corrections: row.corrections,
      review:
        review && (review.total || review.history.length || review.awaitingSync || review.limited)
          ? {
              pending: review.pending,
              limited: review.limited,
              awaitingSync: review.awaitingSync,
              resolved: review.resolved,
              reopened: review.reopened,
              total: review.total,
              observations: review.observations,
              history: review.history.map(({ at, outcome, reason, note, snapshot }) => ({
                at,
                outcome,
                reason,
                note,
                score: snapshot.total,
                limited: snapshot.limited,
                awaitingSync: snapshot.awaitingSync,
                observations: snapshot.observations,
              })),
            }
          : undefined,
    };
  }
  const outcomes = new Map(person.student_id
    ? (await getStudentOutcomes(db, person.student_id, scope.course_id)).map((row) => [row.meeting, row.status])
    : []);
  const meetings = Array.from(
    Map.groupBy(rows, (row) => row.meeting),
    ([id, group]) => {
      const sessions = group.map(session);
      const chosen = sessions[group.findIndex((row) => row.in_history)];
      const status: Status | "open" | "unregistered" =
        chosen && !chosen.implicitAbsence && chosen.status !== "unregistered" && chosen.status !== "open"
          ? chosen.status
          : sessions.some((s) => s.status === "open")
            ? "open"
            : sessions.some((s) => s.status === "absent")
              ? "absent"
              : "unregistered";
      return { id, startsAt: group[0].starts_at.toISOString(), status: outcomes.get(id) ?? status, sessions };
    },
  );
  const totals = {
    ...summarizeAttendance(meetings.map((meeting) => meeting.status), limit?.allowed ?? null),
    pending: meetings.flatMap((m) => m.sessions).filter((s) => s.review?.pending).length,
  };
  return { name: person.name, course: scope.course, group: scope.group, enabled, limit, totals, meetings };
}
export type InstructorHistory = Awaited<ReturnType<typeof instructorHistory>>;
