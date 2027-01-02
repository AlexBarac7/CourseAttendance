import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { forbidden, isId, json } from "../api/courses/access";
import { arrival, classifyCode, rotation, validCode } from "./code";
import { correct, roster, rosterKey } from "./roster";

const invalid = () => json({ error: "Invalid input" }, 400);
const conflict = () => json({ error: "Meeting requires reconciliation" }, 409);
const today = `(m.starts_at at time zone 'Europe/Bucharest')::date =
  (statement_timestamp() at time zone 'Europe/Bucharest')::date`;

export async function manualMatch(db: PoolClient, user: string, code: string) {
  const { rows } = await db.query(
    `select candidate.id,candidate.secret,statement_timestamp() as received
     from enrollments e join meetings m using(course_id,group_id)
     join lateral (
       select s.id,s.secret from attendance_sessions s
       where s.meeting_id=m.id and s.closed_at is null and s.expires_at>statement_timestamp()
       union all
       select p.id,p.secret from private.offline_preparations p
       where p.meeting_id=m.id and ${today}
       and not exists(select 1 from attendance_sessions s where s.id=p.id)
     ) candidate on true where e.student_id=$1`, [user]);
  const matches = rows.filter(row => validCode(row.secret, code, row.received.getTime()));
  if (matches.length > 1) return json({ error: "Ambiguous code" }, 409);
  return matches[0]?.id ?? invalid();
}

export async function pendingAttempt(db: PoolClient, id: string, user: string, code: string, submission: unknown) {
  const { rows: [lab] } = await db.query(
    `select p.secret from private.offline_preparations p join meetings m on m.id=p.meeting_id
     join enrollments e using(course_id,group_id)
     where p.id=$1 and e.student_id=$2 and ${today} for share of e,m`, [id, user]);
  if (!lab) return forbidden();
  await db.query("select pg_advisory_xact_lock(hashtext($1),hashtext($2))", [id, user]);
  const attempt = submission ?? randomUUID();
  const { rows: [prior] } = await db.query(
    `select outcome,received_at from private.offline_attempts
     where session_id=$1 and student_id=$2 and submission_id=$3`, [id, user, attempt]);
  if (prior) {
    if (prior.outcome === "pending") return json({ status: "pending", checked_in_at: prior.received_at }, 202);
    return prior.outcome === "rate_limited" ? json({ error: "Too many attempts" }, 429) : invalid();
  }
  const { rows: [waiting] } = await db.query(
    "select received_at from private.offline_attempts where session_id=$1 and student_id=$2 and outcome='pending'", [id, user]);
  const { rows: [limit] } = await db.query(
    `select clock_timestamp() as now,count(*)::int as attempts from private.offline_attempts
     where session_id=$1 and student_id=$2 and received_at>clock_timestamp()-interval '60 seconds'`, [id, user]);
  const time = limit.now.getTime();
  const classification = limit.attempts >= 5 ? null : classifyCode(lab.secret, code, time);
  const offsets = { current: 0, previous: -1, next: 1, stale: -2 };
  const window = classification && classification !== "invalid" ? Math.floor(time / rotation) + offsets[classification] : null;
  const outcome = !classification ? "rate_limited" : classification === "invalid" ? "invalid_code"
    : classification === "stale" ? "stale_code" : "pending";
  if (outcome === "pending" && waiting) return json({ status: "pending", checked_in_at: waiting.received_at }, 202);
  await db.query(
    `insert into private.offline_attempts(session_id,student_id,submission_id,received_at,outcome,code_classification,matched_window)
     values ($1,$2,$3,$4,$5,$6,$7)`, [id, user, attempt, limit.now, outcome, classification, window]);
  if (!classification) return json({ error: "Too many attempts" }, 429);
  return outcome === "pending" ? json({ status: outcome, checked_in_at: limit.now }, 202) : invalid();
}

async function applyAttempts(db: PoolClient, id: string, session: { opened_at: Date; expires_at: Date; closed_at: Date | null; starts_at: Date }) {
  const { rows } = await db.query(
    `select a.*,exists(select 1 from enrollments e join meetings m using(course_id,group_id)
       join attendance_sessions s on s.meeting_id=m.id where s.id=$1 and e.student_id=a.student_id) as enrolled
     from private.offline_attempts a where session_id=$1 order by received_at`, [id]);
  for (const attempt of rows) {
    let outcome = attempt.outcome;
    if (outcome === "accepted" || outcome === "rejected") continue;
    if (outcome === "pending") {
      const received = attempt.received_at;
      const accepted = attempt.enrolled && received >= session.opened_at && received < session.expires_at
        && (!session.closed_at || received < session.closed_at);
      await db.query("update private.offline_attempts set outcome=$4 where session_id=$1 and student_id=$2 and submission_id=$3",
        [id, attempt.student_id, attempt.submission_id, accepted ? "accepted" : "rejected"]);
      if (accepted) {
        outcome = "accepted";
        await db.query(
          `insert into attendance_records(session_id,student_id,checked_in_at,status) values($1,$2,$3,$4)
           on conflict(session_id,student_id) do update set checked_in_at=excluded.checked_in_at`,
          [id, attempt.student_id, received, arrival(session.starts_at.getTime(), received.getTime())]);
      } else {
        outcome = session.closed_at && received >= session.closed_at && session.closed_at < session.expires_at
          ? "session_closed" : "session_expired";
      }
    }
    const verified = !["session_closed","session_expired"].includes(outcome);
    await db.query(
      `insert into private.attendance_attempts(session_id,student_id,submission_id,received_at,outcome,code_classification,matched_window)
       values ($1,$2,$3,$4,$5,$6,$7)`, [id, attempt.student_id, attempt.submission_id, attempt.received_at,
        outcome, verified ? attempt.code_classification : null, verified ? attempt.matched_window : null]);
  }
}

function timestamp(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 8640000000000000;
}

export async function sync(db: PoolClient, id: string, user: string, body: Record<string, unknown>) {
  const { openedAt, expiresAt, closedAt, changes } = body;
  if (!timestamp(openedAt) || !timestamp(expiresAt) || Number(expiresAt) <= Number(openedAt) ||
      closedAt !== undefined && (!timestamp(closedAt) || Number(closedAt) < Number(openedAt)) ||
      !Array.isArray(changes) || changes.some(c => !c || !isId(c.id) || !timestamp(c.at) || typeof c.key !== "string"))
    return invalid();
  const { rows: [meeting] } = await db.query(
    `select m.id,m.starts_at,clock_timestamp() as now from meetings m join course_instructors i using(course_id)
     where i.instructor_id=$2 and (exists(select 1 from private.offline_preparations p where p.id=$1 and p.meeting_id=m.id and p.instructor_id=$2)
       or exists(select 1 from attendance_sessions s where s.id=$1 and s.meeting_id=m.id and s.opened_by=$2))
     for update of m for share of i`, [id,user]);
  if (!meeting) return forbidden();
  const now = meeting.now.getTime();
  if (Number(openedAt)>now || Number(closedAt)>now || changes.some(c => c.at>now)) return invalid();
  const { rows: [prepared] } = await db.query(
    "select secret from private.offline_preparations where id=$1 for update", [id]);
  const { rows: [session] } = await db.query(
    "select * from attendance_sessions where id=$1 for update", [id]);
  if (session?.manual_only) return conflict();
  if (session && (session.opened_at.getTime() !== openedAt || session.expires_at.getTime() !== expiresAt))
    return conflict();

  if (!session) {
    if (!prepared) return forbidden();
    const existing = await db.query(
      `select s.closed_at is null and s.expires_at>clock_timestamp() as active,
         p.id is not null and not s.manual_only as independent
       from attendance_sessions s left join private.offline_preparations p on p.id=s.id
       where s.meeting_id=$1`, [meeting.id]);
    if (existing.rows.some(row => !row.independent)) return conflict();
    if (closedAt === undefined && Number(expiresAt) > now && existing.rows.some(row => row.active))
      return json({ error: "Wait for local closure" }, 409);
    await db.query(
      `update attendance_sessions set closed_at=expires_at
       where meeting_id=$1 and closed_at is null and expires_at<=clock_timestamp()`, [meeting.id]);
    const end = Math.min(Number(expiresAt), Number(closedAt ?? Infinity));
    const closed = closedAt !== undefined || end <= now ? new Date(end) : null;
    const { rows: [created] } = await db.query(
      `insert into attendance_sessions(id,meeting_id,opened_by,opened_at,expires_at,closed_at,secret)
       values($1,$2,$3,$4,$5,$6,$7) returning *`,
      [id, meeting.id,user,new Date(Number(openedAt)),new Date(Number(expiresAt)),closed,prepared.secret]);
    await applyAttempts(db, id, { ...created, starts_at: meeting.starts_at });
  } else if (closedAt !== undefined && !session.closed_at) {
    await db.query("update attendance_sessions set closed_at=least(expires_at,$2) where id=$1",
      [id,new Date(Number(closedAt))]);
  }
  const { rows: [current] } = await db.query(
    "select closed_at is null and expires_at>clock_timestamp() as active from attendance_sessions where id=$1", [id]);
  for (const change of changes) {
    const saved = await db.query(
      `insert into private.offline_operations(session_id,operation_id,instructor_id) values($1,$2,$3)
       on conflict do nothing`, [id,change.id,user]);
    if (!saved.rowCount) continue;
    const people = await roster(db,id,current.active,true);
    const person = people.find(p => p.key === change.key);
    if (!person) return conflict();
    const duringSession = change.at < Number(expiresAt) &&
      change.at <= Number(closedAt ?? session?.closed_at ?? Infinity);
    const result = await correct(db,id,user,people,duringSession,{ ...change, version: person.version },new Date(change.at));
    if (!result.ok) return result;
  }
  return json({ saved: true, active: current.active });
}

export async function fallback(db: PoolClient, meeting: string, user: string, body: Record<string, unknown>, method: string) {
  const { rows: [allowed] } = await db.query(
    `select m.id from meetings m join course_instructors i using(course_id)
     where m.id=$1 and i.instructor_id=$2 for update of m for share of i`, [meeting,user]);
  if (!allowed) return forbidden();
  const { rows } = await db.query(
    `select p.id,a.student_id,e.matriculation_number,coalesce(e.full_name,'Student ' || left(a.student_id::text,8)) as name,
      a.received_at from private.offline_preparations p join private.offline_attempts a on a.session_id=p.id
     join meetings m on m.id=p.meeting_id join private.attendance_members e using(course_id,group_id,student_id)
     where p.meeting_id=$1 and a.outcome='pending' order by a.received_at`, [meeting]);
  const attempts = rows.map(r => ({ session: r.id, name: r.name, received: r.received_at,
    key: rosterKey(r.id,r.student_id,r.matriculation_number) }));
  if (method === "GET") return json({ attempts });
  const index = attempts.findIndex(a => a.key === body.key && a.session === body.session);
  if (index < 0) return conflict();
  const attempt = rows[index];
  await db.query("select id from private.offline_preparations where id=$1 for update", [attempt.id]);
  await db.query(
    `insert into attendance_sessions(id,meeting_id,opened_by,opened_at,expires_at,closed_at,secret,manual_only)
     select id,meeting_id,$2,statement_timestamp(),statement_timestamp(),statement_timestamp(),secret,true
     from private.offline_preparations where id=$1 on conflict(id) do nothing`, [attempt.id,user]);
  const people = await roster(db,attempt.id,false);
  const person = people.find(p => p.key === body.key);
  if (!person) return conflict();
  const result = await correct(db,attempt.id,user,people,false,{ ...body, version: person.version });
  if (result.ok) await db.query(
    "update private.offline_attempts set outcome='accepted' where session_id=$1 and student_id=$2 and outcome='pending'",
    [attempt.id,attempt.student_id]);
  return result;
}
