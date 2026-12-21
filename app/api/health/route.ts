import { serverPool } from "../database";
const headers = { "Cache-Control": "no-store" };
let pool: ReturnType<typeof serverPool> | undefined;
export async function GET() {
  const connectionString = process.env.DATABASE_URL;
  if (connectionString) {
    try {
      pool ??= serverPool(connectionString, 1);
      await pool.query("select 1");
      return Response.json({ status: "ok" }, { headers });
    } catch {
      // The public response must not expose connection details.
    }
  }

  return Response.json({ status: "unavailable" }, { status: 503, headers });
}
