import { courseReport } from "../../../../../attendance/course-report";
import { buildWorkbook } from "../../../../../attendance/report-workbook";
import { XLSX_TYPE } from "../../../../../roster/format";
import { databaseError, forbidden, json } from "../../../access";
import { reportAccess } from "../access";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: RouteContext<"/api/courses/[courseId]/report/export">) {
  const { courseId } = await params;
  const access = await reportAccess(request, courseId);
  if (access instanceof Response) return access;
  const { period, pool, instructor } = access;
  if (!period) return json({ error: "Report period required" }, 400);
  try {
    const report = await courseReport(pool, instructor, courseId, period);
    if (!report) return forbidden();
    const bytes = await buildWorkbook(report);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": XLSX_TYPE,
        "Content-Disposition": `attachment; filename="prezenta-${period.start}-${period.end}.xlsx"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return databaseError(error as { code: string });
  }
}
