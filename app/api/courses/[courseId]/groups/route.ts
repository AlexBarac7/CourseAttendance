import { accountForRequest, adminForRequest, databaseError, isId, json, nameFrom, readBody } from "../../access";

type Context = RouteContext<"/api/courses/[courseId]/groups">;

export async function GET(_request: Request, { params }: Context) {
  const account = await accountForRequest();
  if (account instanceof Response) return account;
  const { courseId } = await params;
  if (!isId(courseId)) return json({ error: "Invalid course ID" }, 400);

  const { data, error } = await account.client.from("course_groups").select("id,course_id,name")
    .eq("course_id", courseId).order("name");
  return error ? databaseError(error) : json({ groups: data });
}

export async function POST(request: Request, { params }: Context) {
  const account = await adminForRequest();
  if (account instanceof Response) return account;
  const { courseId } = await params;
  const body = await readBody(request);
  if (body instanceof Response) return body;
  const name = nameFrom(body);
  if (!isId(courseId) || !name) return json({ error: "Invalid course ID or group name" }, 400);

  const { data, error } = await account.client.from("course_groups")
    .insert({ course_id: courseId, name }).select("id,course_id,name").single();
  return error ? databaseError(error) : json({ group: data }, 201);
}
