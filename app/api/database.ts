import { Pool } from "pg";
const loopbackHosts = new Set(["127.0.0.1", "localhost", "[::1]"]);
export function serverPool(connectionString: string, max: number) {
  const url = new URL(connectionString);
  for (const key of url.searchParams.keys()) {
    if (key === "host" || key.startsWith("ssl")) {
      throw new Error("Configure the database host and TLS outside the query string.");
    }
  }
  const ca = process.env.DATABASE_CA_CERT;
  const localSocket = decodeURIComponent(url.hostname).startsWith("/");
  const ssl =
    ca || (!localSocket && !loopbackHosts.has(url.hostname)) ? { ca, rejectUnauthorized: true } : false;
  const pool = new Pool({
    connectionString,
    ssl,
    max,
    connectionTimeoutMillis: 2500,
    query_timeout: 3000,
    allowExitOnIdle: true,
  });
  pool.on("error", () => {
    // The pool drops broken idle connections. The next request checks a new one.
  });
  return pool;
}
