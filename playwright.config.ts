import { defineConfig } from "@playwright/test";

// Failure snapshots can include the values of the demo login fields.
process.env.PLAYWRIGHT_NO_COPY_PROMPT = "1";

const liveUrl = process.env.SMOKE_BASE_URL;
const localUrl = "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  use: { baseURL: liveUrl || localUrl },
  webServer: liveUrl ? undefined : [
    { command: "npm start -- --hostname 127.0.0.1 --port 3100", url: localUrl,
      env: { SYNTHETIC_ATTENDANCE_PROFILES: "1", SYNTHETIC_ATTENDANCE_NETWORK: "1" } },
    {
      command: "npm start -- --hostname 127.0.0.1 --port 3102",
      url: "http://127.0.0.1:3102",
      env: { SYNTHETIC_ATTENDANCE_PROFILES: "0" },
    },
    {
      command: "npm start -- --hostname 127.0.0.1 --port 3101",
      url: "http://127.0.0.1:3101",
      env: { DATABASE_URL: "postgresql://127.0.0.1:1/postgres" },
    },
  ],
});
