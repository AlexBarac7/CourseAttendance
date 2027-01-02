import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { getOutcomes, type MeetingOutcome } from "./outcomes";
import { json } from "../api/courses/access";
import { correctionStatus, reasons, statuses, type Correction, type Status } from "./correction";

type Person = {
  student_id: string | null;
  matriculation_number: string | null;
  name: string;
  checked_in_at: Date | null;
  status: Status | null;
  joined_later: boolean;
  joined_at: Date | null;
  corrections: Correction[];
  reconciliation: string | null;
  reconciled: Status | "clarification" | null;
  decision: string | null;
  evidence: { checked: string | null; status: Status | null; manual: boolean; opened: string }[] | null;
};
const digest = (...values: unknown[]) => createHash("sha256").update(JSON.stringify(values)).digest("hex");

export function rosterKey(session: string, student: string | null, matriculation: string | null) {
  return digest(session, student, matriculation);
}

export function outcomeVersion(row: MeetingOutcome) {
  return digest(row.session_id, row.status, row.changed_at, row.active, row.reconciliation);
}

export async function roster(db: PoolClient, id: string, active: boolean, sourceOnly = false) {
  const { rows } = await db.query<Person>(
    `
    select p.student_id,p.matriculation_number,p.joined_at,coalesce(p.full_name,'Student ' || left(p.student_id::text,8)) as name,
      r.checked_in_at,r.status,o.version as reconciliation,o.status as reconciled,o.decision_id as decision,o.evidence,
      (s.manual_only or coalesce(p.joined_at>least(s.closed_at,s.expires_at),false) or x.session_id is not null) as joined_later,
      coalesce(h.changes,'[]'::jsonb) as corrections
    from attendance_sessions s join meetings m on m.id=s.meeting_id
    join private.attendance_members p using(course_id,group_id)
    left join private.offline_reconciliation o on not $2 and not s.manual_only and o.meeting_id=m.id
      and exists(select 1 from private.offline_preparations where id=s.id)
      and (o.student_id=p.student_id or (o.student_id is null and p.student_id is null and o.matriculation_number=p.matriculation_number))
    left join attendance_records r on r.session_id=s.id and r.student_id=p.student_id
    left join private.pre_enrollment_sessions x on x.session_id=s.id and x.student_id=p.student_id
    left join lateral (
      select jsonb_agg(jsonb_build_object('previous',previous_status,'status',status,'reason',reason,
        'note',note,'at',changed_at) order by id) as changes
      from private.attendance_corrections a where (a.session_id=s.id and a.reconciliation_version is null
        or o.version is not null and a.reconciliation_version is not null and a.session_id in
           (select id from attendance_sessions where meeting_id=m.id)) and
        (a.student_id=p.student_id or (a.student_id is null and p.student_id is null
          and a.matriculation_number=p.matriculation_number))
    ) h on true where s.id=$1 order by name,p.matriculation_number,p.student_id`,
    [id, sourceOnly],
  );
  return rows.map((p) => {
    const key = rosterKey(id, p.student_id, p.matriculation_number);
    const clarification = p.reconciled === "clarification";
    const status = p.reconciliation ? (clarification ? null : p.reconciled as Status | null)
      : p.status ?? p.corrections.at(-1)?.status ?? null;
    const unregistered = !active && p.joined_later && !status && !clarification;
    const version = digest(key, active, status, unregistered, p.corrections.length, p.checked_in_at, p.reconciliation, p.decision);
    return { ...p, status, clarification, unregistered, key, version };
  });
}

export async function correct(
  db: PoolClient,
  id: string,
  user: string,
  rows: Awaited<ReturnType<typeof roster>>,
  active: boolean,
  body: Record<string, unknown>,
  recordedAt?: Date,
) {
  const { version, status, reason, note = "" } = body;
  const invalid = () => json({ error: "Invalid correction" }, 400);
  if (
    typeof version !== "string" ||
    typeof status !== "string" ||
    !Object.hasOwn(statuses, status) ||
    typeof reason !== "string" ||
    !Object.hasOwn(reasons, reason) ||
    typeof note !== "string" ||
    (reason === "other" && !note.trim())
  )
    return invalid();
  const person = rows.find((p) => p.version === version);
  if (!person) return json({ error: "Attendance changed" }, 409);
  if (body.outcomeVersion !== undefined) {
    const outcomes = await getOutcomes(db, {
      student: person.student_id, matriculation: person.matriculation_number, session: id,
    });
    const outcome = outcomes.find((row) => row.session_id === id);
    if (!outcome || outcomeVersion(outcome) !== body.outcomeVersion || outcome.active) {
      return json({ error: "Attendance changed" }, 409);
    }
  }
  const previous = person.clarification ? "clarification" : correctionStatus(person.status, active, person.unregistered);
  if (previous === status) return recordedAt ? json({ saved: true }) : invalid();
  await db.query(
    `insert into private.attendance_corrections
    (session_id,student_id,matriculation_number,instructor_id,previous_status,status,reason,note,changed_at,reconciliation_version)
    values ($1,$2,$3,$4,$5,$6,$7,$8,coalesce($9,clock_timestamp()),$10)`,
    [id, person.student_id, person.matriculation_number, user, previous, status, reason, note.trim(), recordedAt, person.reconciliation],
  );
  if (person.student_id && !person.reconciliation)
    await db.query(
      `insert into attendance_records(session_id,student_id,status)
    values($1,$2,$3) on conflict(session_id,student_id) do update set status=excluded.status`,
      [id, person.student_id, status],
    );
  return json({ saved: true });
}
