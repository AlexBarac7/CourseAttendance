import { accountForRequest, databaseError, forbidden, isId, json } from "../../access";
import { serverPool } from "../../../database";
import { courseReport } from "../../../../attendance/course-report";

let pool: ReturnType<typeof serverPool> | undefined;
type Period = { start: string; end: string; current: boolean };

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function GET(request: Request, { params }: RouteContext<"/api/courses/[courseId]/report">) {
  const account = await accountForRequest();
  if (account instanceof Response) return account;
  if (account.role !== "instructor") return forbidden();
  const { courseId } = await params;
  const query = new URL(request.url).searchParams;
  const start = query.get("start");
  const end = query.get("end");
  const custom = start !== null || end !== null;
  if (!isId(courseId) || (custom && (!start || !end || !validDate(start) || !validDate(end) || start > end))) {
    return json({ error: "Invalid course or period" }, 400);
  }
  try {
    if (!process.env.DATABASE_URL) return json({ error: "Report unavailable" }, 503);
    pool ??= serverPool(process.env.DATABASE_URL, 5);
    const { rows } = await pool.query<Period>(
      `select t.starts_on::text as start,t.ends_on::text as "end",
              (now() at time zone 'Europe/Bucharest')::date between t.starts_on and t.ends_on as current
       from course_instructors i left join private.attendance_terms t on t.course_id=i.course_id
       where i.course_id=$1 and i.instructor_id=$2 order by t.starts_on desc`, [courseId, account.id],
    );
    if (!rows.length) return forbidden();
    const periods = rows.filter((row) => row.start);
    const current = periods.filter((row) => row.current);
    const period = start && end ? { start, end } : current.length === 1 ? current[0] : null;
    if (!period) return json({ periods, report: null });
    const report = await courseReport(pool, account.id, courseId, period);
    return report ? json({ periods, report }) : forbidden();
  } catch (error) {
    return databaseError(error as { code: string });
  }
}
