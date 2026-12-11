import { createHmac, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import pg from "pg";

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

let jwtSecret;
try {
  await db.query("begin");
  await db.query("create schema if not exists compose_local");
  await db.query(`
    create table if not exists compose_local.auth_signing (
      singleton boolean primary key check (singleton),
      jwt_secret text not null
    )
  `);
  await db.query("revoke all on schema compose_local from public");
  await db.query(
    "insert into compose_local.auth_signing (singleton, jwt_secret) values (true, $1) on conflict do nothing",
    [randomBytes(48).toString("base64url")],
  );
  const { rows } = await db.query("select jwt_secret from compose_local.auth_signing where singleton");
  jwtSecret = rows[0].jwt_secret;
  await db.query("commit");
} finally {
  await db.end();
}

function token(role) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const header = encode({ alg: "HS256", typ: "JWT" });
  const payload = encode({ role, iss: "courseattendance-local", exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365 });
  const signature = createHmac("sha256", jwtSecret).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}

const responses = new Map([
  ["/health", () => "ok"],
  ["/jwt-secret", () => jwtSecret],
  ["/anon-key", () => token("anon")],
  ["/service-key", () => token("service_role")],
]);

// Compose keeps this bootstrap interface on its private, unpublished network.
createServer((request, response) => {
  const payload = request.method === "GET" && responses.get(request.url);
  response.writeHead(payload ? 200 : 404, { "Content-Type": "text/plain", "Cache-Control": "no-store" });
  response.end(payload ? payload() : "Unavailable");
}).listen(8081, "0.0.0.0");
