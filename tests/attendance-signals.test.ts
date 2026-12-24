import { expect, it } from "vitest";
import { classifyCode, codeAt } from "../app/attendance/code";
import { explainStaleCode } from "../app/attendance/signals";

it.each(["accepted", "invalid_code", "duplicate", "rate_limited", "session_closed", "session_expired"])(
  "does not flag %s", (outcome) => expect(explainStaleCode(outcome)).toBeNull(),
);

it("keeps each rejected attempt separate and explains uncertainty", () => {
  const signals = ["stale_code", "duplicate", "stale_code"].map(explainStaleCode).filter(Boolean);
  expect(signals).toHaveLength(2);
  expect(signals[0]).toEqual({
    observation: expect.stringMatching(/două rotații.*respinsă/),
    possibleCauses: expect.stringMatching(/fotografie.*întârziere de rețea/),
    limitation: expect.stringContaining("dacă studentul se afla în sală"),
  });
});

it.each([[20000, "previous"], [29000, "stale"]] as const)(
  "uses server receipt after a 12 second delay from %i ms", (shown, expected) => {
    const key = Buffer.alloc(32, 7);
    const classification = classifyCode(key, codeAt(key, shown), shown + 12000);
    expect(classification).toBe(expected);
    const outcome = classification === "stale" ? "stale_code" : "accepted";
    expect(Boolean(explainStaleCode(outcome))).toBe(expected === "stale");
  },
);
