import { databaseError, instructorForGroup, isId, isLocalDate, isLocalTime, json, readBody } from "../../../../../access";

type Context = RouteContext<"/api/courses/[courseId]/groups/[groupId]/meetings/[meetingId]">;

export async function PATCH(request: Request, { params }: Context) {
  const { courseId, groupId, meetingId } = await params;
  if (!isId(courseId) || !isId(groupId) || !isId(meetingId)) return json({ error: "Invalid meeting path" }, 400);
  const client = await instructorForGroup(courseId, groupId);
  if (client instanceof Response) return client;
  const body = await readBody(request);
  if (body instanceof Response) return body;
  if (!isLocalDate(body.date) || !isLocalTime(body.startTime)) {
    return json({ error: "Expected date in YYYY-MM-DD and time in HH:MM" }, 400);
  }

  const { data, error } = await client.rpc("reschedule_meeting", {
    target_course: courseId, target_group: groupId, target_meeting: meetingId,
    meeting_date: body.date, start_time: body.startTime,
  }).maybeSingle();
  if (error) return databaseError(error);
  return data ? json({ meeting: data }) : json({ error: "Meeting not found" }, 404);
}
