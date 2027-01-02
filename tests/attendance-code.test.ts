import * as crypto from "node:crypto";
import { expect, it, vi } from "vitest";
import { classifyCode, codeAt, validCode, arrival } from "../app/attendance/code";
import { localCode, sessionTime } from "../app/attendance/local-code";

vi.mock(import("node:crypto"), async (importOriginal) => ({ ...await importOriginal() }));

const key = Buffer.alloc(32, 7);
const token = codeAt(key, 20000);

it("matches server rotation at boundaries and preserves leading zeroes", async () => {
  const local = await crypto.webcrypto.subtle.importKey("raw", key,
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  let zero = 0;
  while (!codeAt(key, zero).startsWith("0")) zero += 10000;
  for (const time of [9999, 10000, 10001, zero, 1700000000000]) {
    expect(await localCode(local, time)).toBe(codeAt(key, time));
  }
});

it("uses elapsed time while running and rejects backwards time on recovery", () => {
  const anchor = { serverTime: 100000, savedAt: 90000 };
  expect(sessionTime(anchor, 93000)).toBe(103000);
  expect(sessionTime(anchor, 89999)).toBeNull();
});

it("uses six digits", () => expect(token).toMatch(/^\d{6}$/));
it("isolates sessions", () => expect(validCode(Buffer.alloc(32, 9), token, 20000)).toBe(false));
it("rotates on a ten second boundary", () => expect(codeAt(key, 30000)).not.toBe(token));
it("stays stable through the window", () => expect(codeAt(key, 29999)).toBe(token));
it.each([10000, 19999, 20000, 29999, 30000, 39999])("accepts receipt at %i ms", (time) => {
  expect(validCode(key, token, time)).toBe(true);
});
it.each([9999, 40000, 50000])("rejects receipt at %i ms", (time) => {
  expect(validCode(key, token, time)).toBe(false);
});
it.each([20000, 29000])("handles 12 seconds of delay from %i with phone 40s behind", (shown) => {
  const phone = shown - 40000;
  expect(phone).toBeLessThan(0);
  expect(validCode(key, codeAt(key, shown), shown + 12000)).toBe(shown === 20000);
});
it.each([0, 599999, 600000, 600001])("classifies arrival after %i ms", (elapsed) => {
  expect(arrival(10000, 10000 + elapsed)).toBe(elapsed > 600000 ? "late" : "present");
});

it.each([
  [10000, "next"],
  [19999, "next"],
  [20000, "current"],
  [29999, "current"],
  [30000, "previous"],
  [39999, "previous"],
  [40000, "stale"],
  [49999, "stale"],
] as const)("classifies receipt at %i ms as %s", (received, expected) => {
  expect(classifyCode(key, token, received)).toBe(expected);
  expect(validCode(key, token, received)).toBe(expected !== "stale");
});

it("preserves leading zeros when classifying a code", () => {
  const code = codeAt(key, 0);
  expect(code).toMatch(/^0\d{5}$/);
  expect(classifyCode(key, code, 20000)).toBe("stale");
});

it.each([
  ["N+2", codeAt(key, 50000)],
  ["N-3", codeAt(key, 0)],
  ["arbitrary", "123456"],
])("classifies an unmatched %s code as invalid", (_, code) => {
  const analyzed = [10000, 20000, 30000, 40000].map((time) => codeAt(key, time));
  expect(analyzed).not.toContain(code);
  expect(classifyCode(key, code, 30000)).toBe("invalid");
  expect(validCode(key, code, 30000)).toBe(false);
});

it.each(["", "12345", "1234567", "12345a"])("rejects malformed input %j", (code) => {
  expect(classifyCode(key, code, 30000)).toBe("invalid");
});

it.each([
  [30000, 10000, "current"],
  [20000, 10000, "previous"],
  [40000, 10000, "next"],
  [30000, 20000, "current"],
  [30000, 40000, "current"],
  [20000, 40000, "previous"],
] as const)("prefers %i over %i when both windows match", (first, second, expected) => {
  // Simulate two matching windows without searching for real collisions.
  const matches = [codeAt(key, first), codeAt(key, second)];
  const comparison = vi.spyOn(crypto, "timingSafeEqual").mockImplementation(
    (a, b) => matches.includes(a.toString()) && matches.includes(b.toString()),
  );
  try {
    expect(classifyCode(key, matches[1], 30000)).toBe(expected);
    expect(validCode(key, matches[1], 30000)).toBe(true);
  } finally {
    comparison.mockRestore();
  }
});
