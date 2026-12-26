import { createHmac, randomBytes } from "node:crypto";

const valid = /^[0-9a-f]{64}$/;

export function browserPseudonym(key: Buffer, session: string, value?: string) {
  if (!value || !valid.test(value)) return null;
  // Domain-separate this input from the eight-byte rotating-code counter.
  return createHmac("sha256", key).update("browser:" + session + ":" + value).digest();
}

export function syntheticProfilesEnabled() {
  return process.env.SYNTHETIC_ATTENDANCE_PROFILES === "1" &&
    /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(process.env.SUPABASE_URL ?? "");
}

export function profileCookie(request: Request) {
  return request.headers.get("cookie")?.match(/(?:^|;\s*)attendance_profile=([^;]*)/)?.[1];
}

export function prepareProfile(request: Request, session: string, expires: Date) {
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  if (!valid.test(profileCookie(request) ?? "")) {
    const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
    headers.set("Set-Cookie", [
      "attendance_profile=" + randomBytes(32).toString("hex"),
      "Path=/api/attendance/" + session + "/check-in",
      "Expires=" + expires.toUTCString(),
      "HttpOnly", "SameSite=Strict" + secure,
    ].join("; "));
  }
  return new Response(null, { status: 204, headers });
}
