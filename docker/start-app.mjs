import { spawn } from "node:child_process";

const response = await fetch("http://runtime:8081/anon-key");
if (!response.ok) throw new Error("Local Auth bootstrap unavailable.");

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0"], {
  stdio: "inherit",
  env: { ...process.env, SUPABASE_PUBLISHABLE_KEY: await response.text() },
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
server.on("close", (code) => { process.exitCode = code ?? 0; });
