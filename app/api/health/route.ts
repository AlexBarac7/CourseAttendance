import { Pool } from "pg";

const headers = { "Cache-Control": "no-store" };
const loopbackHosts = new Set(["127.0.0.1", "localhost", "[::1]"]);
let pool: Pool | undefined;

export async function GET() {
  const connectionString = process.env.DATABASE_URL;
  if (connectionString) {
    try {
      if (!pool) {
        const url = new URL(connectionString);
        for (const key of url.searchParams.keys()) {
          if (key === "host" || key.startsWith("ssl")) {
            throw new Error("Configure the database host and TLS outside the query string.");
          }
        }
        const ca = process.env.DATABASE_CA_CERT;
        const localSocket = decodeURIComponent(url.hostname).startsWith("/");
        const ssl = ca || (!localSocket && !loopbackHosts.has(url.hostname)) ? { ca, rejectUnauthorized: true } : false;
        pool = new Pool({
          connectionString,
          ssl,
          max: 1,
          connectionTimeoutMillis: 2500,
          query_timeout: 3000,
          allowExitOnIdle: true,
        });
        pool.on("error", () => {
          // The pool drops broken idle connections. The next request checks a new one.
        });
      }
      await pool.query("select 1");
      return Response.json({ status: "ok" }, { headers });
    } catch {
      // The public response must not expose connection details.
    }
  }

  return Response.json({ status: "unavailable" }, { status: 503, headers });
}
