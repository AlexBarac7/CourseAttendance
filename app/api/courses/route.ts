import { accountForRequest, adminForRequest, databaseError, json, nameFrom, readBody } from "./access";

export async function GET() {
  const account = await accountForRequest();
  if (account instanceof Response) return account;
  const { data, error } = await account.client.from("courses").select("id,name").order("name");
  return error ? databaseError(error) : json({ courses: data });
}

export async function POST(request: Request) {
  const account = await adminForRequest();
  if (account instanceof Response) return account;
  const body = await readBody(request);
  if (body instanceof Response) return body;
  const name = nameFrom(body);
  if (!name) return json({ error: "Invalid course name" }, 400);

  const { data, error } = await account.client.from("courses").insert({ name }).select("id,name").single();
  return error ? databaseError(error) : json({ course: data }, 201);
}
