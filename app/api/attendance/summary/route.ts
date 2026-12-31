import { accountForRequest, forbidden, json } from "../../courses/access";
import { serverPool } from "../../database";
import { getStudentOutcomes } from "../../../attendance/outcomes";
import { summarizeAttendance } from "../../../attendance/summary";

let pool: ReturnType<typeof serverPool> | undefined;
export async function GET() {
  const account = await accountForRequest();
  if (account instanceof Response) return account;
  if (account.role !== "student") return forbidden();
  try {
    if (!process.env.DATABASE_URL) throw new Error("Missing database configuration");
    pool ??= serverPool(process.env.DATABASE_URL, 5);
    const outcomes = await getStudentOutcomes(pool, account.id);
    const { rows: courses } = await pool.query<{ id: string; name: string }>(
      "select distinct c.id,c.name from courses c join enrollments e on e.course_id=c.id where e.student_id=$1 order by c.name,c.id", [account.id]);
    const { rows: terms } = await pool.query<{ course_id: string; start: string; end: string; allowed: number }>(
      `select course_id,starts_on::text as start,ends_on::text as end,allowed_absences as allowed
       from private.attendance_terms where (now() at time zone 'Europe/Bucharest')::date between starts_on and ends_on`);
    const { rows: upcoming } = await pool.query<{ id: string; course_id: string; starts_at: Date }>(
      `select m.id,m.course_id,m.starts_at from meetings m join enrollments e using(course_id,group_id)
       where e.student_id=$1 and m.starts_at>now() order by m.starts_at,m.id`, [account.id]);
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bucharest", year: "numeric", month: "2-digit", day: "2-digit" });
    return json({ courses: courses.map((course) => {
      const periods = terms.filter((term) => term.course_id === course.id);
      const term = periods.length === 1 ? periods[0] : null;
      const entries = outcomes.filter((entry) => entry.course_id === course.id && (!term ||
        (date.format(entry.starts_at) >= term.start && date.format(entry.starts_at) <= term.end)));
      return { ...course, ...summarizeAttendance(entries.map((entry) => entry.status), term?.allowed ?? null),
        period: term ? { start: term.start, end: term.end } : null,
        upcoming: upcoming.filter((meeting) => meeting.course_id === course.id) };
    }) });
  } catch {
    return json({ error: "Attendance summary unavailable" }, 503);
  }
}
