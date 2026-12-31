import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const local = JSON.parse(execFileSync("npx", ["--no-install", "supabase", "status", "--output", "json"], {
  encoding: "utf8",
}));
const admin = createClient(local.API_URL, local.SECRET_KEY ?? local.SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const email = `smoke-${randomUUID()}@example.com`;
const password = randomBytes(32).toString("base64url");
const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
if (error || !data.user) throw new Error("Could not provision the local smoke-test account.");

try {
  const result = spawnSync("npx", ["--no-install", "playwright", "test", ...process.argv.slice(2)], {
    stdio: "inherit",
    env: {
      ...process.env,
      SMOKE_BASE_URL: "",
      SUPABASE_URL: local.API_URL,
      SUPABASE_PUBLISHABLE_KEY: local.PUBLISHABLE_KEY ?? local.ANON_KEY,
      DATABASE_URL: local.DB_URL,
      LOCAL_TEST_SUPABASE_ADMIN_KEY: local.SECRET_KEY ?? local.SERVICE_ROLE_KEY,
      DEMO_EMAIL: email,
      DEMO_PASSWORD: password,
    },
  });
  process.exitCode = result.status ?? 1;
} finally {
  const { error: cleanupError } = await admin.auth.admin.deleteUser(data.user.id);
  if (cleanupError) throw new Error("Could not remove the local smoke-test account.");
}
