import { randomBytes, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { Client } from "pg";

test.skip(Boolean(process.env.SMOKE_BASE_URL), "Local PostgreSQL required");

const session = randomUUID();
const student = randomUUID();
const instructor = randomUUID();
const insert = `insert into private.attendance_attempts
  (session_id, student_id, outcome, code_classification, matched_window)
  values ($1, $2, $3, $4, $5)`;

let db: Client;

test.beforeEach(async () => {
  if (!process.env.DATABASE_URL) throw new Error("Missing local DATABASE_URL");
  db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  await db.query("begin");
  await db.query("insert into auth.users(id) values ($1), ($2)", [student, instructor]);
  await db.query("insert into account_roles values ($1, 'student'), ($2, 'instructor')", [student, instructor]);
  await db.query("insert into courses values ($1, 'Synthetic lab')", [session]);
  await db.query("insert into course_groups values ($1, $1, 'Test')", [session]);
  await db.query("insert into meetings values ($1, $1, $1, $1, now())", [session]);
  await db.query(
    `insert into attendance_sessions(id, meeting_id, opened_by, opened_at, expires_at, secret)
     values ($1, $1, $2, now(), now() + interval '30 minutes', $3)`,
    [session, instructor, randomBytes(32)],
  );
});

test.afterEach(async () => {
  await db.query("rollback");
  await db.end();
});

async function rejected(sql: string, values: unknown[], code: string) {
  await db.query("savepoint attempt");
  await expect(db.query(sql, values)).rejects.toMatchObject({ code });
  await db.query("rollback to attempt");
  await db.query("release attempt");
}

test("only consistent outcomes, classifications and generations are stored", async () => {
  const valid = new Set([
    "accepted/current/true", "accepted/previous/true", "accepted/next/true",
    "stale_code/stale/true", "invalid_code/invalid/false", "duplicate/null/false",
    "session_closed/null/false", "session_expired/null/false", "rate_limited/null/false",
  ]);
  const outcomes = ["accepted", "stale_code", "invalid_code", "duplicate",
    "session_closed", "session_expired", "rate_limited", "unknown"];
  for (const outcome of outcomes) {
    for (const classification of ["current", "previous", "next", "stale", "invalid", "unknown", null]) {
      for (const generation of [3000000000, null]) {
        const values = [session, student, outcome, classification, generation];
        if (valid.has(`${outcome}/${classification}/${generation !== null}`)) {
          await db.query(insert, values);
        } else {
          await rejected(insert, values, "23514");
        }
      }
    }
  }
  await rejected(insert, [session, student, null, null, null], "23502");
  const result = await db.query(
    `select count(distinct id)::int as ids, bool_and(received_at between now() and clock_timestamp()) as timed
     from private.attendance_attempts where session_id=$1 and student_id=$2`, [session, student],
  );
  expect(result.rows).toEqual([{ ids: valid.size, timed: true }]);
});

test("attempts require an existing session and student and follow session deletion", async () => {
  for (const [sid, uid] of [[randomUUID(), student], [session, randomUUID()], [session, instructor]]) {
    await rejected(insert, [sid, uid, "duplicate", null, null], "23503");
  }
  await db.query(insert, [session, student, "invalid_code", "invalid", null]);
  await rejected("delete from account_roles where user_id=$1", [student], "23503");
  await db.query("delete from attendance_sessions where id=$1", [session]);
  expect((await db.query("select id from private.attendance_attempts where session_id=$1", [session])).rows).toEqual([]);
});

test("adding and removing attempts leaves academic attendance unique and unchanged", async () => {
  const ids = [session, student];
  await db.query(insert, [...ids, "accepted", "current", 180000000]);
  const records = "select * from attendance_records where session_id=$1 and student_id=$2";
  expect((await db.query(records, ids)).rows).toEqual([]);
  const record = "insert into attendance_records values ($1, $2, now(), 'late') returning *";
  const original = await db.query(record, ids);
  await db.query(insert, [...ids, "duplicate", null, null]);
  await rejected(record, ids, "23505");
  await db.query("delete from private.attendance_attempts where session_id=$1", [session]);
  expect((await db.query(records, ids)).rows).toEqual(original.rows);
});

test("RLS is enabled and client roles have no direct privileges", async () => {
  const access = await db.query(
    `select relrowsecurity, has_table_privilege(role_name, oid,
       'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as allowed
     from pg_class cross join (values ('anon'), ('authenticated')) roles(role_name)
     where oid='private.attendance_attempts'::regclass`,
  );
  expect(access.rows).toEqual(Array(2).fill({ relrowsecurity: true, allowed: false }));
  for (const role of ["anon", "authenticated"]) {
    await db.query(`set local role ${role}`);
    await rejected("select * from private.attendance_attempts", [], "42501");
    await rejected(insert, [session, student, "duplicate", null, null], "42501");
    await db.query("reset role");
  }
});

test("indexes support student timelines and retention by effective session closure", async () => {
  const indexes = await db.query(
    `select indexname, indexdef from pg_indexes
     where (schemaname, tablename) in (('private', 'attendance_attempts'), ('public', 'attendance_sessions'))
       and indexname in ('attendance_attempts_timeline_idx', 'attendance_sessions_retention_idx')`,
  );
  const definitions = Object.fromEntries(indexes.rows.map(row => [row.indexname, row.indexdef]));
  expect(definitions.attendance_attempts_timeline_idx).toContain("(session_id, student_id, received_at)");
  expect(definitions.attendance_sessions_retention_idx).toContain("COALESCE(closed_at, expires_at)");
});

test("only accepted attempts can retain a 32-byte browser pseudonym", async () => {
  await db.query(insert, [session, student, "accepted", "current", 1]);
  await db.query(insert, [session, student, "duplicate", null, null]);
  const update = "update private.attendance_attempts set browser_pseudonym=$1 where outcome=$2 and session_id=$3";
  await db.query(update, [randomBytes(32), "accepted", session]);
  await rejected(update, [randomBytes(31), "accepted", session], "23514");
  await rejected(update, [randomBytes(32), "duplicate", session], "23514");
});

test("network digests are nullable, exactly 32 bytes and restricted to accepted attempts", async () => {
  await db.query(insert, [session, student, "accepted", "current", 1]);
  await db.query(insert, [session, student, "invalid_code", "invalid", null]);
  for (const column of ["network_pseudonym", "network_country_pseudonym"]) {
    const update = `update private.attendance_attempts set ${column}=$1 where outcome=$2 and session_id=$3`;
    await db.query(update, [randomBytes(32), "accepted", session]);
    for (const width of [31, 33]) await rejected(update, [randomBytes(width), "accepted", session], "23514");
    await rejected(update, [randomBytes(32), "invalid_code", session], "23514");
    await db.query(update, [null, "accepted", session]);
  }
});

test("synthetic location accepts campus uncertainty and keeps scenarios private", async () => {
  const sql = "insert into private.synthetic_review_inputs(session_id,student_id,classification,location_scenario) values ($1,$2,$3,$4)";
  await rejected(sql, [session, student, "unknown", null], "23514");
  await rejected(sql, [session, student, null, "unknown"], "23514");
  await rejected(sql, [session, student, "outside", "remote"], "23514");
  await db.query(sql, [session, student, "uncertainCampus", null]);
  for (const role of ["anon", "authenticated"]) {
    await db.query("set local role " + role);
    await rejected("select * from private.synthetic_review_inputs", [], "42501");
    await rejected("update private.synthetic_review_inputs set classification=null", [], "42501");
    await db.query("reset role");
  }
});
