import {
  accountForRequest, databaseError, forbidden, instructorForGroup, isId, isLocalDate, isLocalTime, json,
  readBody, visibleGroup,
} from "../../../../access";

type Context = RouteContext<"/api/courses/[courseId]/groups/[groupId]/meetings">;

export async function GET(_request: Request, { params }: Context) {
  const account = await accountForRequest();
  if (account instanceof Response) return account;
  if (account.role !== "instructor" && account.role !== "student") return forbidden();
  const { courseId, groupId } = await params;
  if (!isId(courseId) || !isId(groupId)) return json({ error: "Invalid course or group ID" }, 400);
  const denied = await visibleGroup(account.client, courseId, groupId);
  if (denied) return denied;

  const { data, error } = await account.client.from("meetings").select("id,starts_at")
    .eq("course_id", courseId).eq("group_id", groupId).order("starts_at");
  return error ? databaseError(error) : json({ meetings: data });
}

export async function POST(request: Request, { params }: Context) {
  const { courseId, groupId } = await params;
  if (!isId(courseId) || !isId(groupId)) return json({ error: "Invalid course or group ID" }, 400);
  const client = await instructorForGroup(courseId, groupId);
  if (client instanceof Response) return client;
  const body = await readBody(request);
  if (body instanceof Response) return body;
  if (!isLocalDate(body.firstDate) || !isLocalDate(body.lastDate) || !isLocalTime(body.startTime)) {
    return json({ error: "Expected dates in YYYY-MM-DD and time in HH:MM" }, 400);
  }

  const { data, error } = await client.rpc("create_weekly_meetings", {
    target_course: courseId, target_group: groupId,
    first_date: body.firstDate, last_date: body.lastDate, start_time: body.startTime,
  }).order("starts_at");
  return error ? databaseError(error) : json({ meetings: data }, 201);
}
