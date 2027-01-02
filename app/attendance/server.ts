import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { accountForRequest, forbidden, isId, json, readBody } from "../api/courses/access";
import { serverPool } from "../api/database";
import { browserPseudonym, prepareProfile, profileCookie, syntheticProfilesEnabled } from "./browser";
import { networkPseudonyms, syntheticNetworkHeaders } from "./network";
import { classifyLocation } from "./location";
import { arrival, classifyCode, codeAt, rotation } from "./code";
import { instructorHistory } from "./history";
import { getStudentOutcomes } from "./outcomes";
import { correct, roster } from "./roster";
import { decide, evaluateSession } from "./review";
import { sync, pendingAttempt, manualMatch, fallback } from "./sync";
import { prepareOffline } from "./offline";

let pool: ReturnType<typeof serverPool> | undefined;
const closed = () => json({ error: "Session closed" }, 410);
const invalid = () => json({ error: "Invalid input" }, 400);
type Action = "sync" | "fallback" | "prepare" | "offline" | "open" | "details" | "code" | "history" | "roster" | "correct" | "review" | "close" | "check-in";
type Body = Record<string, unknown>;

export function handler(action: Action) {
  return async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
    const prepare = action === "check-in" && request.method === "GET";
    if (prepare && !syntheticProfilesEnabled()) return new Response(null, { status: 204 });
    const account = await accountForRequest();
    if (account instanceof Response) return account;
    if (account.role !== (action === "check-in" ? "student" : "instructor")) return forbidden();
    const id = (await params).id.toLowerCase();
    if (!isId(id) && !(action === "check-in" && id === "manual" && !prepare)) return invalid();
    const body = request.method === "POST" ? await readBody(request) :
      action === "roster" ? { key: new URL(request.url).searchParams.get("key") } : {};
    if (body instanceof Response) return body;

    let db: PoolClient | undefined;
    try {
      if (!process.env.DATABASE_URL) throw new Error("Missing database configuration");
      pool ??= serverPool(process.env.DATABASE_URL, 5);
      if (prepare) {
        const { rows } = await pool.query(
          `select s.expires_at, exists (
             select 1 from private.synthetic_review_inputs
             where session_id=$1 and student_id=$2 and location_scenario is not null
           ) as simulate_location
           from attendance_sessions s join meetings m on m.id=s.meeting_id
           join enrollments e using(course_id,group_id)
           where s.id=$1 and e.student_id=$2 and s.closed_at is null and s.expires_at > now()`,
          [id, account.id],
        );
        if (!rows.length) return forbidden();
        const response = prepareProfile(request, id, rows[0].expires_at);
        if (!process.env.VERCEL && rows[0].simulate_location) response.headers.set("X-Synthetic-Location", "1");
        return response;
      }
      db = await pool.connect();
      await db.query("begin");
      const result =
        action === "sync" ? await sync(db, id, account.id, body)
          : action === "fallback" ? await fallback(db, id, account.id, body, request.method)
          : action === "prepare"
          ? await prepareOffline(db, id, account.id, body.device)
          : action === "open"
          ? await open(db, id, account.id, body)
          : action === "check-in"
            ? await checkIn(db, id, account.id, body, request)
            : await manage(db, id, account.id, action, body);
      await db.query(!result.ok && (action === "sync" || action === "fallback") ? "rollback" : "commit");
      return result;
    } catch {
      // Discard the connection on error, rolling back any unfinished transaction.
      db?.release(true);
      db = undefined;
      return json({ error: "Attendance unavailable" }, 503);
    } finally {
      db?.release();
    }
  };
}

async function open(db: PoolClient, meeting: string, user: string, body: Body) {
  const minutes = body.minutes ?? 30;
  if (typeof minutes !== "number" || !Number.isSafeInteger(minutes) || minutes < 1 || minutes > 2147483647)
    return invalid();
  const allowed = await db.query(
    `select m.id from meetings m join course_instructors i using(course_id)
    where m.id=$1 and i.instructor_id=$2 for update of m`,
    [meeting, user],
  );
  if (!allowed.rowCount) return forbidden();
  await db.query(
    `update attendance_sessions set closed_at=expires_at
    where meeting_id=$1 and closed_at is null and expires_at<=clock_timestamp()`,
    [meeting],
  );
  const current = await db.query(
    "select id from attendance_sessions where meeting_id=$1 and closed_at is null",
    [meeting],
  );
  if (current.rowCount) return json(current.rows[0]);
  const inserted = await db.query(
    `insert into attendance_sessions(meeting_id,opened_by,opened_at,expires_at,secret)
    values ($1,$2,statement_timestamp(),statement_timestamp()+make_interval(mins=>$3),$4) returning id`,
    [meeting, user, minutes, randomBytes(32)],
  );
  return json(inserted.rows[0], 201);
}

async function manage(db: PoolClient, id: string, user: string, action: Action, body: Body) {
  const enabled = syntheticProfilesEnabled() && !process.env.VERCEL;
  if (action === "correct" || action === "review") {
    await db.query(
      `select m.id from meetings m join attendance_sessions s on s.meeting_id=m.id
       join course_instructors i using(course_id) where s.id=$1 and i.instructor_id=$2 for update of m`, [id,user]);
  }
  const lock = action === "close" || action === "correct" || action === "review" ? "for update of s for share of i" :
    action === "roster" || action === "history" ? "for share of i" : "";
  if (action === "review" && !enabled) return forbidden();
  const {
    rows: [s],
  } = await db.query(
    `select s.id,s.meeting_id,s.opened_at,s.expires_at,s.closed_at,
    m.group_id,m.course_id,c.name as course,g.name as "group",m.starts_at
    from attendance_sessions s join meetings m on m.id=s.meeting_id
    join course_instructors i on i.course_id=m.course_id
    join courses c on c.id=m.course_id join course_groups g on g.id=m.group_id
    where s.id=$1 and i.instructor_id=$2 ${lock}`,
    [id, user],
  );
  if (!s) return forbidden();
  const {
    rows: [{ now }],
  } = await db.query("select clock_timestamp() as now");
  const active = !s.closed_at && now < s.expires_at;
  if (action === "history") {
    const person = (await roster(db, id, active)).find(row => row.key === body.key);
    if (!person) return forbidden();
    return json(await instructorHistory(db, s, person, enabled));
  }
  if (action === "close") {
    await db.query(
      "update attendance_sessions set closed_at=least(clock_timestamp(),expires_at) where id=$1 and closed_at is null",
      [id],
    );
    return json({ active: false });
  }
  if (action === "code" || action === "offline") {
    if (!active) return closed();
    const {
      rows: [{ secret }],
    } = await db.query("select secret from attendance_sessions where id=$1", [id]);
    const time = now.getTime();
    if (action === "offline") {
      return json({
        meeting: s.meeting_id, session: s.id, instructor: user, key: secret.toString("base64"),
        serverTime: time, openedAt: s.opened_at.getTime(), expiresAt: s.expires_at.getTime(),
        startsAt: s.starts_at, course: s.course, group: s.group,
        roster: (await roster(db, id, active)).map(({ name, key, status, corrections }) => ({ name, key, status, corrections })),
      });
    }
    return json({
      code: codeAt(secret, time),
      remaining: Math.min(rotation - (time % rotation), s.expires_at - time),
    });
  }
  if (action === "roster" || action === "review" || action === "correct") {
    // At expiry wait for the last accepted check-in before the panel stops polling.
    if (!active && action === "roster")
      await db.query("select id from attendance_sessions where id=$1 for update", [id]);
    // Serialize pending-account corrections with the existing import transaction.
    if (action === "correct")
      await db.query("select id from courses where id=$1 for share", [s.course_id]);
    const rows = await roster(db, id, active);
    if (action === "correct") return correct(db, id, user, rows, active, body);
    if (action === "roster" && body.key != null) {
      const row = rows.find((person) => person.key === body.key);
      if (!row) return forbidden();
      const { version, status, unregistered, corrections, clarification, evidence } = row;
      return json({ active, row: { version, status, unregistered, corrections, clarification, evidence } });
    }
    const evaluation = enabled ? await evaluateSession(db, id) : null;
    if (action === "review")
      return decide(db, id, user, rows.filter(p => !p.unregistered), evaluation!.evaluate, body);
    return json({ active, enabled, context: evaluation?.context,
      rows: rows.map(p => ({
        key: p.key, version: p.version, name: p.name, checked_in_at: p.checked_in_at,
        status: p.status, unregistered: p.unregistered, corrections: p.corrections,
        clarification: p.clarification, evidence: p.evidence,
        review: p.student_id && !p.unregistered ? evaluation?.evaluate(p.student_id, p.version) : undefined,
      })),
    });
  }
  return json({ ...s, active });
}

// Synthetic offsets north of a fictitious building. Only the server selects a scenario.
const northMeters: Record<string, number> = { lab: 30, near: 95, far: 105, campus: 200, boundary: 305, remote: 500 };
const syntheticCampus = [
  { east: -300, north: -300 }, { east: 300, north: -300 },
  { east: 300, north: 300 }, { east: -300, north: 300 },
];

async function applySyntheticLocation(db: PoolClient, session: string, student: string, consent: boolean) {
  const { rows } = await db.query(
    `select location_scenario from private.synthetic_review_inputs
     where session_id=$1 and student_id=$2 and location_scenario is not null for update`,
    [session, student],
  );
  if (!rows.length) return;
  const north = consent ? northMeters[rows[0].location_scenario] : undefined;
  const reading = north === undefined ? null : { latitude: north * 180 / (Math.PI * 6371000), longitude: 0, accuracy: 10 };
  const result = classifyLocation(reading, { latitude: 0, longitude: 0 }, syntheticCampus);
  await db.query(
    `update private.synthetic_review_inputs set classification=$3, location_scenario=null
     where session_id=$1 and student_id=$2`,
    [session, student, result],
  );
}

async function checkIn(db: PoolClient, id: string, user: string, body: Body, request: Request): Promise<Response> {
  if ("classification" in body || "score" in body || "location" in body || "locationScenario" in body) return invalid();
  if (body.locationConsent !== undefined && typeof body.locationConsent !== "boolean") return invalid();
  if (body.attemptId !== undefined && !isId(body.attemptId)) return invalid();
  if (typeof body.code !== "string" || !/^\d{6}$/.test(body.code)) return invalid();
  if (id === "manual") {
    const match = await manualMatch(db, user, body.code);
    if (match instanceof Response) return match;
    const result = await checkIn(db, match, user, body, request);
    return result.ok ? json({ ...await result.json(), session: match }, result.status) : result;
  }
  const prepared = await db.query("select id from private.offline_preparations where id=$1 for share", [id]);
  // A shared lock permits independent students while excluding manual closure.
  const {
    rows: [s],
  } = await db.query(
    `select s.secret,s.closed_at,s.expires_at,s.closed_at < s.expires_at as manually_closed,m.starts_at
    from attendance_sessions s join meetings m on m.id=s.meeting_id
    join enrollments e using(course_id,group_id)
    where s.id=$1 and e.student_id=$2 for share of s,e,m`,
    [id, user],
  );
  if (!s) return prepared.rowCount ? pendingAttempt(db, id, user, body.code, body.attemptId) : forbidden();
  await db.query("select pg_advisory_xact_lock(hashtext($1),hashtext($2))", [id, user]);
  const prior = await db.query(
    "select status,checked_in_at from attendance_records where session_id=$1 and student_id=$2",
    [id, user],
  );
  const {
    rows: [{ now }],
  } = await db.query<{ now: Date }>("select clock_timestamp() as now");

  // The per-student advisory lock also serializes the bounded journal writes.
  async function recordAttempt(
    outcome: string,
    classification: ReturnType<typeof classifyCode> | null = null,
    matchedWindow: number | null = null,
    since: Date | null = null,
  ) {
    const evidence = outcome === "accepted" ? networkPseudonyms(s.secret, id, syntheticNetworkHeaders()) : null;
    await db.query(
      `insert into private.attendance_attempts
       (session_id,student_id,received_at,outcome,code_classification,matched_window,browser_pseudonym,
        network_pseudonym,network_country_pseudonym,submission_id)
       select $1,$2,$3,$4,$5,$6,$8::bytea,$9::bytea,$10::bytea,$11::uuid
       where $7::timestamptz is null or not exists (
         select 1 from private.attendance_attempts
         where session_id=$1 and student_id=$2 and outcome=$4 and received_at >= $7
       )`,
      [id, user, now, outcome, classification, matchedWindow, since,
        outcome === "accepted" && syntheticProfilesEnabled()
          ? browserPseudonym(s.secret, id, profileCookie(request)) : null,
        evidence?.network ?? null, evidence?.country ?? null, syntheticProfilesEnabled() && !process.env.VERCEL ? body.attemptId ?? null : null],
    );
  }

  if (prepared.rowCount && !prior.rowCount) {
    const { rows: [attempt] } = await db.query(
      "select outcome from private.offline_attempts where session_id=$1 and student_id=$2 and outcome in ('pending','rejected')",
      [id, user]);
    if (attempt) return json({ status: attempt.outcome });
  }
  const recent = new Date(now.getTime() - 60_000);
  if (prior.rowCount) {
    await recordAttempt("duplicate", null, null, recent);
    return json(prior.rows[0]);
  }
  if (s.closed_at || now >= s.expires_at) {
    await recordAttempt(s.manually_closed ? "session_closed" : "session_expired", null, null, recent);
    return closed();
  }
  const {
    rows: [limit],
  } = await db.query(
    `insert into private.attendance_limits as l values($1,$2,$3,1)
    on conflict(session_id,student_id) do update set
    attempts=case when l.window_start <= $3::timestamptz-interval '60 seconds' then 1 else l.attempts+1 end,
    window_start=case when l.window_start <= $3::timestamptz-interval '60 seconds' then $3 else l.window_start end
    returning attempts, window_start`,
    [id, user, now],
  );
  if (limit.attempts > 5) {
    await recordAttempt("rate_limited", null, null, limit.window_start);
    return json({ error: "Too many attempts" }, 429);
  }

  const classification = classifyCode(s.secret, body.code, now.getTime());
  if (classification === "invalid") {
    await recordAttempt("invalid_code", classification);
    return invalid();
  }
  const offsets = { current: 0, previous: -1, next: 1, stale: -2 };
  const matchedWindow = Math.floor(now.getTime() / rotation) + offsets[classification];
  if (classification === "stale") {
    await recordAttempt("stale_code", classification, matchedWindow);
    return invalid();
  }
  const status = arrival(s.starts_at.getTime(), now.getTime());
  await db.query(
    "insert into attendance_records(session_id,student_id,checked_in_at,status) values($1,$2,$3,$4)",
    [id, user, now, status],
  );
  await db.query("delete from private.attendance_limits where session_id=$1 and student_id=$2", [id, user]);
  await recordAttempt("accepted", classification, matchedWindow);
  if (syntheticProfilesEnabled() && !process.env.VERCEL)
    await applySyntheticLocation(db, id, user, body.locationConsent === true);
  return json({ status, checked_in_at: now }, 201);
}

export async function studentSessions() {
  const account = await accountForRequest();
  if (account instanceof Response) return account;
  if (account.role !== "student") return forbidden();
  try {
    if (!process.env.DATABASE_URL) throw new Error("Missing database configuration");
    pool ??= serverPool(process.env.DATABASE_URL, 5);
    const { rows } = await pool.query(
      `select s.id, m.id as meeting, m.starts_at, c.id as course_id, c.name as course, g.name as subgroup,
              s.expires_at, s.closed_at is null and s.expires_at > now() as active,
              coalesce(r.status, a.outcome) as status, coalesce(r.checked_in_at,a.received_at) as checked_in_at,
              a.outcome as validation,
              r.status is null and (s.manual_only or coalesce(e.joined_at>least(s.closed_at,s.expires_at),false)
                or x.session_id is not null) as unregistered,
              case when h.last_change is null or h.last_change<=v.decided_at then v.reason end as reason,
              h.corrections
       from enrollments e0
       join private.attendance_members e using(course_id,group_id,student_id)
       join meetings m using (course_id, group_id)
       join courses c on c.id=m.course_id
       join course_groups g on g.id=m.group_id
       join attendance_sessions s on s.meeting_id=m.id
       left join attendance_records r on r.session_id=s.id and r.student_id=e.student_id
       left join private.offline_attempts a on a.session_id=s.id and a.student_id=e.student_id and a.outcome in ('pending','rejected')
       left join private.pre_enrollment_sessions x on x.session_id=s.id and x.student_id=e.student_id
       left join lateral (
         select max(a.changed_at) as last_change,
                jsonb_agg(jsonb_build_object('at',a.changed_at,'previous',a.previous_status,
                  'status',a.status,'reason',a.reason) order by a.id) as corrections
         from private.attendance_corrections a where a.student_id=e.student_id
           and (a.session_id=s.id or (a.reconciliation_version is not null and a.session_id in
             (select id from attendance_sessions where meeting_id=m.id)))
       ) h on true
       left join lateral (
         select reason,decided_at from private.attendance_reviews
         where session_id=s.id and student_id=e.student_id and outcome='confirm'
         order by decided_at desc,id desc limit 1
       ) v on true
       where e.student_id=$1
       order by s.expires_at, s.id`,
      [account.id],
    );
    const waiting = await pool.query(
      `select p.id,m.id as meeting,m.starts_at,c.id as course_id,c.name as course,g.name as subgroup,
        false as active,false as in_history,a.received_at as checked_in_at,a.outcome as status
      from private.offline_attempts a join private.offline_preparations p on p.id=a.session_id
      join meetings m on m.id=p.meeting_id join enrollments e using(course_id,group_id)
      join courses c on c.id=m.course_id join course_groups g on g.id=m.group_id
      where a.student_id=$1 and e.student_id=$1 and a.outcome='pending'
        and not exists(select 1 from attendance_sessions s where s.id=p.id)`, [account.id]);
    const outcomes = new Map((await getStudentOutcomes(pool, account.id)).map((row) => [row.meeting, row]));
    return json({ sessions: [...waiting.rows, ...rows.map((row) => {
      const outcome = outcomes.get(row.meeting);
      const in_history = outcome?.session_id === row.id;
      if (row.validation && row.status === row.validation) return { ...row, in_history };
      if (!in_history || !outcome) return { ...row, in_history };
      return { ...row, in_history,
        status: outcome.status === "open" || outcome.status === "unregistered" ? null : outcome.status,
        unregistered: outcome.status === "unregistered",
      };
    })] });
  } catch {
    return json({ error: "Attendance unavailable" }, 503);
  }
}
