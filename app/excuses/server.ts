import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { accountForRequest, forbidden, isId, json, readBody } from "../api/courses/access";
import { serverPool } from "../api/database";
import { getStudentOutcomes } from "../attendance/outcomes";
import { validDocument, validRejection } from "./model";

type Account = Exclude<Awaited<ReturnType<typeof accountForRequest>>, Response>;
type Body = Record<string, unknown>;
type Context = { params: Promise<{ id: string }> };
type Saved = { id: string; course_id: string; student_id: string; version: number; notes: string; file_ids: string[]; submission: Body };
type Item = { meeting_id: string; status: string; reason: string | null; explanation: string };
type Document = { id: string; student_id: string; request_id: string | null; path: string; name: string; type: string; size: number };
const bucket = "absence-excuses";
let pool: ReturnType<typeof serverPool> | undefined;
function database() {
  if (!process.env.DATABASE_URL) throw new Error("Missing database configuration");
  return pool ??= serverPool(process.env.DATABASE_URL, 5);
}
const invalid = (error = "Datele cererii nu sunt valide.") => json({ error }, 400);
const conflict = (error = "Cererea s-a schimbat. Reîncarcă lista înainte de a continua.") => json({ error }, 409);
function ids(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.every(isId) &&
    new Set(value.map(v => v.toLowerCase())).size === value.length;
}
function attachmentInput(body: Body) {
  return ids(body.files) && body.files.length <= 3 && (body.notes === undefined || typeof body.notes === "string");
}
// Persist only the command fields, so harmless transport fields do not change retry identity.
function command(body: Body) {
  return Object.fromEntries(["id", "courseId", "version", "action", "meetings", "files", "notes", "outcome", "reason", "explanation"]
    .filter(key => body[key] !== undefined).map(key => [key, body[key]]));
}
async function transaction(run: (db: PoolClient) => Promise<Response>, read = false) {
  let db: PoolClient | undefined;
  try {
    db = await database().connect();
    await db.query(read ? "begin isolation level repeatable read read only" : "begin");
    const response = await run(db);
    await db.query(response.ok ? "commit" : "rollback");
    return response;
  } catch (error) {
    db?.release(true);
    db = undefined;
    if (error && typeof error === "object" && "code" in error && error.code === "23505") return conflict();
    return json({ error: "Motivările nu sunt disponibile momentan. Reîncearcă." }, 503);
  } finally { db?.release(); }
}
async function access() {
  const account = await accountForRequest();
  if (account instanceof Response) return account;
  return account.role === "student" || account.role === "instructor" ? account : forbidden();
}
async function snapshot(db: PoolClient, id: string, actor: string, action: string, body: Body) {
  await db.query(`insert into private.excuse_history(request_id,version,actor_id,action,command,notes,items,files)
    select r.id,r.version,$2,$3,$4,r.notes,
      (select jsonb_agg(jsonb_build_object('meeting_id',i.meeting_id,'starts_at',m.starts_at,
        'status',i.status,'reason',i.reason,'explanation',i.explanation) order by m.starts_at,i.meeting_id)
       from private.excuse_items i join meetings m on m.id=i.meeting_id where i.request_id=r.id),
      (select jsonb_agg(jsonb_build_object('id',f.id,'name',f.name,'type',f.type,'size',f.size) order by f.id)
       from private.excuse_files f where f.id=any(r.file_ids))
    from private.excuse_requests r where r.id=$1`, [id, actor, action, command(body)]);
}
async function lockAttendance(db: PoolClient, meetings: string[]) {
  // Match opening's meeting-before-session lock order, then serialize with corrections and reviews.
  await db.query("select id from meetings where id=any($1::uuid[]) order by id for share", [meetings]);
  await db.query("select id from attendance_sessions where meeting_id=any($1::uuid[]) order by id for update", [meetings]);
}
async function duplicate(db: PoolClient, student: string, meetings: string[], except?: string) {
  const { rows } = await db.query(`select request_id from private.excuse_items
    where student_id=$1 and meeting_id=any($2::uuid[]) and status<>'cancelled'
      and ($3::uuid is null or request_id<>$3) limit 1`, [student, meetings, except]);
  return rows.length ? json({ error: "Absența are deja o cerere. Deschide cererea existentă.", requestId: rows[0].request_id }, 409) : null;
}
async function files(db: PoolClient, account: Account, fileIds: string[], request?: string) {
  const { rows } = await db.query<Document>("select * from private.excuse_files where id=any($1::uuid[]) order by id for update", [fileIds]);
  if (rows.length !== fileIds.length || rows.some(f => f.student_id !== account.id || (f.request_id && f.request_id !== request)))
    return forbidden();
  for (const f of rows) {
    // Download through the owner's authenticated Storage client. A reservation alone is not evidence of a finished upload.
    const { data, error } = await account.client.storage.from(bucket).download(f.path);
    if (error || !data || data.size !== f.size) return invalid("Un document nu este încărcat complet. Reîncearcă încărcarea.");
    const bytes = new Uint8Array(await data.slice(0, 40).arrayBuffer());
    const ascii = new TextDecoder("ascii").decode(bytes);
    const recognized = f.type === "application/pdf" ? ascii.startsWith("%PDF-") :
      f.type === "image/jpeg" ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 :
      f.type === "image/png" ? [137,80,78,71,13,10,26,10].every((v,i) => bytes[i] === v) :
      ascii.slice(4,8) === "ftyp" && /heic|heix|hevc|hevx|mif1|msf1/.test(ascii.slice(8));
    if (!recognized) return invalid("Conținutul documentului nu corespunde formatului selectat.");
  }
  return rows;
}
async function attach(db: PoolClient, id: string, fileIds: string[]) {
  await db.query("update private.excuse_files set request_id=$1 where id=any($2::uuid[])", [id, fileIds]);
}

export async function excuses(request: Request) {
  const account = await access();
  if (account instanceof Response) return account;
  if (request.method === "GET") return transaction(db => list(db, account), true);
  if (account.role !== "student") return forbidden();
  const body = await readBody(request);
  if (body instanceof Response) return body;
  if (!isId(body.id) || !isId(body.courseId) || !ids(body.meetings) || !attachmentInput(body)) return invalid();
  const { id, courseId, meetings } = body as { id: string; courseId: string; meetings: string[] };
  return transaction(async db => {
    await db.query("select pg_advisory_xact_lock(hashtext($1),hashtext($2))", [account.id, courseId]);
    const { rows: previous } = await db.query("select student_id,submission=$2::jsonb as same from private.excuse_requests where id=$1", [id, command(body)]);
    if (previous.length) return previous[0].student_id !== account.id ? forbidden() :
      previous[0].same ? json({ id }) : conflict();
    const existing = await duplicate(db, account.id, meetings);
    if (existing) return existing;
    const documents = await files(db, account, body.files as string[]);
    if (documents instanceof Response) return documents;
    await lockAttendance(db, meetings);
    const outcomes = await getStudentOutcomes(db, account.id);
    if (meetings.some(id => !outcomes.some(o => o.meeting === id && o.course_id === courseId && o.status === "absent"))) return invalid();
    await db.query(`insert into private.excuse_requests(id,student_id,course_id,notes,file_ids,submission)
      values ($1,$2,$3,$4,$5,$6)`, [id, account.id, courseId, body.notes ?? "", body.files, command(body)]);
    await db.query(`insert into private.excuse_items(request_id,meeting_id,student_id)
      select $1,unnest($2::uuid[]),$3`, [id, meetings, account.id]);
    await attach(db, id, body.files as string[]);
    await snapshot(db, id, account.id, "submit", body);
    return json({ id }, 201);
  });
}

async function list(db: PoolClient, account: Account) {
  const { rows: courses } = await db.query(`select distinct c.id,c.name from courses c where
    ($2='student' and exists(select 1 from enrollments e where e.course_id=c.id and e.student_id=$1)) or
    ($2='instructor' and exists(select 1 from course_instructors i where i.course_id=c.id and i.instructor_id=$1)) order by c.name,c.id`, [account.id, account.role]);
  const { rows: requests } = await db.query<Saved & { course: string; student_name: string }>(`select r.*,c.name as course,
    coalesce((select max(p.full_name) from private.attendance_members p where p.course_id=r.course_id and p.student_id=r.student_id),
      'Student ' || left(r.student_id::text,8)) as student_name
    from private.excuse_requests r join courses c on c.id=r.course_id where
    ($2='student' and r.student_id=$1) or ($2='instructor' and exists(select 1 from course_instructors i where i.course_id=r.course_id and i.instructor_id=$1))
    order by r.updated_at desc,r.id`, [account.id, account.role]);
  const outcomes = new Map<string, Awaited<ReturnType<typeof getStudentOutcomes>>>();
  if (account.role === "student") outcomes.set(account.id, await getStudentOutcomes(db, account.id));
  const result = [];
  for (const r of requests) {
    if (!outcomes.has(r.student_id)) outcomes.set(r.student_id, await getStudentOutcomes(db, r.student_id));
    const { rows: items } = await db.query(`select i.meeting_id,i.status,i.reason,i.explanation,m.starts_at
      from private.excuse_items i join meetings m on m.id=i.meeting_id where request_id=$1 order by m.starts_at,m.id`, [r.id]);
    const { rows: documents } = await db.query("select id,name,type,size from private.excuse_files where id=any($1::uuid[]) order by id", [r.file_ids]);
    const { rows: history } = await db.query("select version,action,at,notes,items,files from private.excuse_history where request_id=$1 order by version", [r.id]);
    result.push({ id: r.id, course_id: r.course_id, course: r.course, student_id: r.student_id, student_name: r.student_name,
      version: r.version, notes: r.notes, files: documents, history,
      items: items.map(i => ({ ...i, corrected: outcomes.get(r.student_id)!.some(o => o.meeting === i.meeting_id && (o.status === "present" || o.status === "late")) })) });
  }
  return json({ role: account.role, courses, absences: (outcomes.get(account.id) ?? []).filter(o => o.status === "absent"), requests: result });
}

export async function change(request: Request, { params }: Context) {
  const account = await access();
  if (account instanceof Response) return account;
  const { id } = await params;
  const body = await readBody(request);
  if (body instanceof Response) return body;
  if (!isId(id) || !Number.isSafeInteger(body.version) || Number(body.version) < 1 || !ids(body.meetings)) return invalid();
  const action = body.action;
  if (typeof action !== "string" || !["edit", "cancel", "resubmit", "decide"].includes(action)) return invalid();
  if ((action === "decide") !== (account.role === "instructor")) return forbidden();
  if ((action === "edit" || action === "resubmit") && !attachmentInput(body)) return invalid();
  if (action === "decide" && (body.outcome !== "approved" && body.outcome !== "rejected" ||
    body.outcome === "rejected" && !validRejection(body.reason, body.explanation ?? ""))) return invalid();
  return transaction(async db => {
    const { rows: allowed } = await db.query<Saved>(`select r.* from private.excuse_requests r where r.id=$1 and
      (($3='student' and r.student_id=$2) or ($3='instructor' and exists(select 1 from course_instructors i where i.course_id=r.course_id and i.instructor_id=$2)))`, [id, account.id, account.role]);
    if (!allowed.length) return forbidden();
    const scope = allowed[0];
    await db.query("select pg_advisory_xact_lock(hashtext($1),hashtext($2))", [scope.student_id, scope.course_id]);
    if (account.role === "instructor") {
      const assignment = await db.query("select course_id from course_instructors where course_id=$1 and instructor_id=$2 for share", [scope.course_id, account.id]);
      if (!assignment.rowCount) return forbidden();
    }
    const { rows: [saved] } = await db.query<Saved>("select * from private.excuse_requests where id=$1 for update", [id]);
    if (!saved) return forbidden();
    if (saved.version !== body.version) return conflict();
    const { rows: items } = await db.query<Item>("select * from private.excuse_items where request_id=$1 order by meeting_id", [id]);
    const meetings = body.meetings as string[];
    const selected = items.filter(i => meetings.includes(i.meeting_id));
    if (action !== "edit" && (selected.length !== meetings.length || selected.some(i => i.status !== (action === "resubmit" ? "rejected" : "pending")))) return invalid();
    if (action === "edit" && (!items.some(i => i.status === "pending") || selected.some(i => i.status !== "pending"))) return conflict();
    if (action === "edit" || action === "resubmit") {
      const documents = await files(db, account, body.files as string[], id);
      if (documents instanceof Response) return documents;
    }
    await lockAttendance(db, [...new Set([...meetings,...items.map(i => i.meeting_id)])]);
    const outcomes = await getStudentOutcomes(db, saved.student_id);
    if (action === "decide" && meetings.some(m => !outcomes.some(o => o.meeting === m && o.status === "absent")))
      return conflict("Prezența a fost corectată. Cererea și istoricul sunt păstrate, dar această decizie nu mai poate fi aplicată.");
    if (action === "edit" || action === "resubmit") {
      if (meetings.some(m => !outcomes.some(o => o.meeting === m && o.course_id === saved.course_id && o.status === "absent"))) return invalid();
      const existing = await duplicate(db, saved.student_id, meetings, id);
      if (existing) return existing;
      if (action === "edit") {
        // Removed pending dates remain in previous snapshots. Only explicit cancellations count as cancelled.
        await db.query("delete from private.excuse_items where request_id=$1 and status='pending' and not(meeting_id=any($2::uuid[]))", [id, meetings]);
        await db.query(`insert into private.excuse_items(request_id,meeting_id,student_id)
          select $1,unnest($2::uuid[]),$3 on conflict(request_id,meeting_id) do nothing`, [id, meetings, saved.student_id]);
      } else {
        await db.query("update private.excuse_items set status='pending',reason=null,explanation='',decided_at=null where request_id=$1 and meeting_id=any($2::uuid[])", [id, meetings]);
      }
      await attach(db, id, body.files as string[]);
      await db.query("update private.excuse_requests set notes=$2,file_ids=$3 where id=$1", [id, body.notes ?? "", body.files]);
    } else if (action === "cancel") {
      await db.query("update private.excuse_items set status='cancelled' where request_id=$1 and meeting_id=any($2::uuid[])", [id, meetings]);
    } else {
      await db.query(`update private.excuse_items set status=$3,reason=$4,explanation=$5,decided_at=clock_timestamp()
        where request_id=$1 and meeting_id=any($2::uuid[])`, [id, meetings, body.outcome,
        body.outcome === "rejected" ? body.reason : null, body.outcome === "rejected" ? body.explanation ?? "" : ""]);
    }
    await db.query("update private.excuse_requests set version=version+1,updated_at=clock_timestamp() where id=$1", [id]);
    await snapshot(db, id, account.id, String(action), body);
    return json({ id, version: saved.version+1 });
  });
}

export async function upload(request: Request) {
  const account = await access();
  if (account instanceof Response) return account;
  if (account.role !== "student") return forbidden();
  const body = await readBody(request);
  if (body instanceof Response) return body;
  if (!validDocument(body)) return invalid();
  const id = randomUUID();
  const path = `${account.id}/${id}`;
  try {
    // Commit the reservation before Storage evaluates its insert policy.
    await database().query("insert into private.excuse_files(id,student_id,path,name,type,size) values ($1,$2,$3,$4,$5,$6)",
      [id, account.id, path, body.name, body.type, body.size]);
    const { data, error } = await account.client.storage.from(bucket).createSignedUploadUrl(path, { upsert: false });
    if (error || !data) {
      await database().query("delete from private.excuse_files where id=$1 and request_id is null", [id]);
      throw new Error("Upload reservation unavailable");
    }
    return json({ id, uploadUrl: data.signedUrl }, 201);
  } catch { return json({ error: "Încărcarea nu este disponibilă momentan. Reîncearcă." }, 503); }
}

export async function document(_request: Request, { params }: Context) {
  const account = await access();
  if (account instanceof Response) return account;
  const { id } = await params;
  if (!isId(id)) return invalid();
  try {
    const { rows } = await database().query<{ path: string }>(`select f.path from private.excuse_files f
      where f.id=$1 and (($3='student' and f.student_id=$2) or ($3='instructor' and exists(
        select 1 from private.excuse_requests r join course_instructors i on i.course_id=r.course_id
        where r.id=f.request_id and i.instructor_id=$2)))`, [id, account.id, account.role]);
    if (!rows.length) return forbidden();
    const { data, error } = await account.client.storage.from(bucket).createSignedUrl(rows[0].path, 60, { download: true });
    if (error || !data) return json({ error: "Documentul nu este disponibil momentan." }, 503);
    return new Response(null, { status: 303, headers: { Location: data.signedUrl, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
  } catch { return json({ error: "Documentul nu este disponibil momentan." }, 503); }
}
