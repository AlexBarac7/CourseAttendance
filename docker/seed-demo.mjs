import { text } from "node:stream/consumers";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL;
const apiUrl = process.env.SUPABASE_URL;
if (!databaseUrl?.includes("@%2Fvar%2Frun%2Fpostgresql/") || apiUrl !== "http://gateway:8000") {
  throw new Error("Run this command inside the local Compose app service.");
}

const password = await text(process.stdin);
if (password.length < 12) throw new Error("Choose a local demo password with at least 12 characters.");
const response = await fetch("http://runtime:8081/service-key");
if (!response.ok) throw new Error("Local Auth bootstrap unavailable.");
const admin = createClient(apiUrl, await response.text(), {
  auth: { autoRefreshToken: false, persistSession: false },
});
const db = new pg.Client({ connectionString: databaseUrl });
const instructorEmail = "compose-instructor@example.test";
const studentEmail = "compose-student-demo@ulbsibiu.ro";
const course = "9c785af4-fc13-41c9-a36b-a2f71d67683e";
const firstGroup = "bdcc395b-a9b2-4d3b-9c79-5c0bd68545ff";
const secondGroup = "7e5298b7-5434-4a63-8bda-83b188d7b465";

async function demoAccount(email, role) {
  const { rows } = await db.query(
    "select u.id, ar.role from auth.users u left join public.account_roles ar on ar.user_id = u.id where u.email = $1",
    [email],
  );
  if (rows.length > 1 || (rows[0]?.role && rows[0].role !== role)) {
    throw new Error("An incompatible local account already uses this demo email.");
  }
  const attributes = { password, email_confirm: true };
  const { data, error } = rows.length
    ? await admin.auth.admin.updateUserById(rows[0].id, attributes)
    : await admin.auth.admin.createUser({ email, ...attributes });
  if (error || !data.user) throw new Error("Could not provision the local demo account.");
  return data.user.id;
}

await db.connect();
try {
  const instructor = await demoAccount(instructorEmail, "instructor");
  const student = await demoAccount(studentEmail, "student");

  await db.query("begin");
  await db.query(
    "insert into public.account_roles (user_id, role) values ($1, 'instructor'), ($2, 'student') on conflict do nothing",
    [instructor, student],
  );
  await db.query("insert into public.courses (id, name) values ($1, 'Compose Demo Lab') on conflict (id) do nothing", [course]);
  await db.query(
    "insert into public.course_groups (id, course_id, name) values ($1, $2, '31/1'), ($3, $2, '31/2') on conflict (id) do nothing",
    [firstGroup, course, secondGroup],
  );
  await db.query("insert into public.course_instructors (course_id, instructor_id) values ($1, $2) on conflict do nothing",
    [course, instructor]);

  const { rows } = await db.query(
    "select 1 from public.meetings where course_id = $1 and group_id = $2 limit 1", [course, firstGroup],
  );
  if (!rows.length) {
    await db.query("select * from public.create_weekly_meetings($1, $2, date '2027-01-11', date '2027-01-25', time '10:00')",
      [course, firstGroup]);
  }
  await db.query("commit");
  console.log(`Instructor: ${instructorEmail}\nStudent: ${studentEmail}\nCourse: Compose Demo Lab`);
} finally {
  await db.end();
}
