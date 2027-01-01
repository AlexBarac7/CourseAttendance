import { accountForRequest, databaseError, forbidden, isId, json } from "../../access";
import { serverPool } from "../../../database";

let pool: ReturnType<typeof serverPool> | undefined;

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function reportAccess(request: Request, courseId: string) {
  const account = await accountForRequest();
  if (account instanceof Response) return account;
  if (account.role !== "instructor") return forbidden();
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
    return { pool, instructor: account.id, period: start && end ? { start, end } : null };
  } catch (error) {
    return databaseError(error as { code: string });
  }
}
