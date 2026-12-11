import { adminForRequest, databaseError, isId, json, readBody } from "../../access";

export async function POST(request: Request, { params }: RouteContext<"/api/courses/[courseId]/instructors">) {
  const account = await adminForRequest();
  if (account instanceof Response) return account;
  const { courseId } = await params;
  const body = await readBody(request);
  if (body instanceof Response) return body;
  if (!isId(courseId) || !isId(body.instructorId)) {
    return json({ error: "Invalid course or instructor ID" }, 400);
  }

  const { data, error } = await account.client.from("course_instructors")
    .insert({ course_id: courseId, instructor_id: body.instructorId })
    .select("course_id,instructor_id").single();
  return error ? databaseError(error) : json({ assignment: data }, 201);
}
