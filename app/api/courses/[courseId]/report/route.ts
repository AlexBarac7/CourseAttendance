import { databaseError, forbidden, json } from "../../access";
import { courseReport } from "../../../../attendance/course-report";
import { reportAccess } from "./access";

type Period = { start: string; end: string; current: boolean };

export async function GET(request: Request, { params }: RouteContext<"/api/courses/[courseId]/report">) {
  const { courseId } = await params;
  const access = await reportAccess(request, courseId);
  if (access instanceof Response) return access;
  const { pool, instructor } = access;
  try {
    const { rows } = await pool.query<Period>(
      `select t.starts_on::text as start,t.ends_on::text as "end",
              (now() at time zone 'Europe/Bucharest')::date between t.starts_on and t.ends_on as current
       from course_instructors i left join private.attendance_terms t on t.course_id=i.course_id
       where i.course_id=$1 and i.instructor_id=$2 order by t.starts_on desc`, [courseId, instructor],
    );
    if (!rows.length) return forbidden();
    const periods = rows.filter((row) => row.start);
    const current = periods.filter((row) => row.current);
    const period = access.period ?? (current.length === 1 ? current[0] : null);
    if (!period) return json({ periods, report: null });
    const report = await courseReport(pool, instructor, courseId, period);
    return report ? json({ periods, report }) : forbidden();
  } catch (error) {
    return databaseError(error as { code: string });
  }
}
