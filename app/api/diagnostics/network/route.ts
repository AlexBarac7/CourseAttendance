import { forbidden, json, readBody } from "../../courses/access";
import { authorize, inspect } from "./check";

// Public verifier only. The random diagnostic code lives in the owner's local process.
const verifier = "07f352ed9a5157b12249e8f9023d6e658e6b14a1bc764e1cca50a5af7388bba6";
const expires = Date.parse("2026-12-26T22:19:00Z");

export async function POST(request: Request) {
  const body = await readBody(request);
  if (body instanceof Response) return body;
  if (!authorize(body.code, verifier, expires, Date.now())) return forbidden();
  const env = process.env.VERCEL_ENV;
  if (env !== "preview" && env !== "production") return json({ error: "Unavailable" }, 503);
  return json({ environment: env, checks: inspect(request.headers) });
}
