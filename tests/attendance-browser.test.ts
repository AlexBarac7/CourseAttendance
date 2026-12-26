import { randomBytes, randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import { browserPseudonym, syntheticProfilesEnabled } from "../app/attendance/browser";

const key = randomBytes(32);
const session = randomUUID();
const value = randomBytes(32).toString("hex");

test("one profile is stable within a session and isolated across sessions", () => {
  const digest = browserPseudonym(key, session, value);
  expect(digest).toHaveLength(32);
  expect(digest).toEqual(browserPseudonym(key, session, value));
  expect(digest).not.toEqual(Buffer.from(value, "hex"));
  expect(digest).not.toEqual(browserPseudonym(key, randomUUID(), value));
  expect(digest).not.toEqual(browserPseudonym(key, session, randomBytes(32).toString("hex")));
});

test("missing and malformed browser inputs are unavailable", () => {
  for (const input of [undefined, "", "invalid", "z".repeat(64), value + "0"]) {
    expect(browserPseudonym(key, session, input)).toBeNull();
  }
});

test("collection is off by default and unavailable with hosted Supabase", () => {
  try {
    vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("SYNTHETIC_ATTENDANCE_PROFILES", undefined);
    expect(syntheticProfilesEnabled()).toBe(false);
    vi.stubEnv("SYNTHETIC_ATTENDANCE_PROFILES", "1");
    expect(syntheticProfilesEnabled()).toBe(true);
    vi.stubEnv("SUPABASE_URL", "https://localhost.example.com");
    expect(syntheticProfilesEnabled()).toBe(false);
  } finally {
    vi.unstubAllEnvs();
  }
});
