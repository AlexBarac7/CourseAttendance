import { authClientForRequest } from "@/app/auth/server";

type AuthClient = NonNullable<Awaited<ReturnType<typeof authClientForRequest>>>;
type DatabaseError = { code: string };

export function json(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function forbidden() {
  return json({ error: "Forbidden" }, 403);
}

export function databaseError(error: DatabaseError) {
  switch (error.code) {
    case "42501":
      return forbidden();
    case "23505":
      return json({ error: "Already exists or conflicts with an existing record" }, 409);
    case "22007":
    case "22008":
    case "22023":
    case "23503":
    case "23514":
      return json({ error: "Invalid input" }, 400);
    default:
      return json({ error: "Scheduling data unavailable" }, 503);
  }
}

export async function accountForRequest() {
  const client = await authClientForRequest();
  if (!client) return json({ error: "Authentication unavailable" }, 503);

  const { data: { user }, error } = await client.auth.getUser();
  if (!user || error) return json({ error: "Authentication required" }, 401);

  const { data, error: roleError } = await client.from("account_roles")
    .select("role").eq("user_id", user.id).maybeSingle();
  if (roleError) return databaseError(roleError);
  if (!data) return forbidden();

  return { client, id: user.id, role: data.role };
}

export async function adminForRequest() {
  const account = await accountForRequest();
  if (account instanceof Response) return account;
  return account.role === "admin" ? account : forbidden();
}

export async function visibleGroup(client: AuthClient, courseId: string, groupId: string) {
  const { data, error } = await client.from("course_groups").select("id")
    .eq("course_id", courseId).eq("id", groupId).maybeSingle();
  if (error) return databaseError(error);
  if (!data) return forbidden();
}

export async function instructorForCourse(courseId: string) {
  const account = await accountForRequest();
  if (account instanceof Response) return account;
  if (account.role !== "instructor") return forbidden();

  const { data, error } = await account.client.from("course_instructors").select("course_id")
    .eq("course_id", courseId).eq("instructor_id", account.id).maybeSingle();
  if (error) return databaseError(error);
  if (!data) return forbidden();

  return account.client;
}

export async function instructorForGroup(courseId: string, groupId: string) {
  const client = await instructorForCourse(courseId);
  if (client instanceof Response) return client;

  return (await visibleGroup(client, courseId, groupId)) ?? client;
}

export function isId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
}

export async function readBody(request: Request) {
  const origin = request.headers.get("origin");
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  if (origin && origin !== `${url.protocol}//${host}`) return forbidden();
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") return json({ error: "Expected application/json" }, 415);

  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ error: "Expected a JSON object" }, 400);
  }
  return body as Record<string, unknown>;
}

export function nameFrom(body: Record<string, unknown>) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  return name.length >= 1 && name.length <= 120 ? name : null;
}

export function isLocalDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isLocalTime(value: unknown): value is string {
  return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}
