import { expect, it } from "vitest";
import { classifyCode, codeAt } from "../app/attendance/code";
import { evaluateBrowserSignals, evaluateNetworkSignals, explainStaleCode } from "../app/attendance/signals";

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

function accepted(student: string, ms = 0) {
  return {
    id: student + "-" + ms, session_id: "lab", student_id: student,
    outcome: "accepted", browser_pseudonym: Buffer.alloc(32, 7), received_at: new Date(ms),
  };
}

it.each([0, 999, 1000, 1001, 75000])("evaluates both accounts at %i ms in either order", ms => {
  const a = accepted("a");
  const b = accepted("b", ms);
  const signals = evaluateBrowserSignals([a, b]);
  expect(evaluateBrowserSignals([b, a])).toEqual(signals);
  expect(signals).toHaveLength(ms <= 1000 ? 4 : 2);
  for (const student of ["a", "b"]) {
    const own = signals.filter(signal => signal.student_id === student);
    expect(own[0]).toMatchObject({
      session_id: "lab", type: "shared_browser", accountCount: 2,
      observation: expect.stringMatching(/2 conturi.*profil/),
      possibleCauses: expect.stringContaining("împrumut"),
      limitation: expect.stringContaining("cine"),
    });
    if (ms <= 1000) expect(own[1]).toMatchObject({
      type: "rapid_check_in", intervalMs: ms, observation: expect.stringContaining(ms + " ms"),
      possibleCauses: expect.stringContaining("rețea"), limitation: expect.stringContaining("conturi"),
    });
  }
  expect(JSON.stringify(signals)).not.toContain(a.browser_pseudonym.toString("hex"));
  expect(JSON.stringify(signals)).not.toContain("browser_pseudonym");
});

it("uses the nearest distinct account once per signal without changing the input", () => {
  const attempts = [accepted("c", 20000), accepted("b", 800), accepted("a"), accepted("d", 900)];
  const original = attempts.map(row => ({ ...row }));
  const signals = evaluateBrowserSignals(attempts);
  expect(signals.filter(s => s.type === "shared_browser").map(s => s.accountCount)).toEqual([4, 4, 4, 4]);
  expect(signals.filter(s => s.type === "rapid_check_in").map(s => [s.student_id, s.intervalMs]))
    .toEqual([["a", 800], ["b", 100], ["d", 100]]);
  expect(attempts).toEqual(original);
});

it("ignores retries and uses only the first acceptance per account and session", () => {
  const a = accepted("a");
  expect(evaluateBrowserSignals([a])).toEqual([]);
  expect(evaluateBrowserSignals([a, accepted("a", 100)])).toEqual([]);
  for (const outcome of ["duplicate", "stale_code", "invalid_code", "rate_limited", "session_closed", "session_expired"]) {
    expect(evaluateBrowserSignals([a, { ...accepted("b"), outcome }])).toEqual([]);
  }
  const signals = evaluateBrowserSignals([accepted("a", 1900), accepted("b", 2000), a]);
  expect(signals.map(s => s.type)).toEqual(["shared_browser", "shared_browser"]);
});

it("isolates sessions and profiles and never matches unavailable pseudonyms", () => {
  const a = accepted("a");
  const b = accepted("b");
  expect(evaluateBrowserSignals([a, { ...b, session_id: "other" }])).toEqual([]);
  expect(evaluateBrowserSignals([a, { ...b, browser_pseudonym: Buffer.alloc(32, 1) }])).toEqual([]);
  for (const browser_pseudonym of [null, Buffer.alloc(0)]) {
    expect(evaluateBrowserSignals([a, { ...b, browser_pseudonym }])).toEqual([]);
    expect(evaluateBrowserSignals([{ ...a, browser_pseudonym }, { ...b, browser_pseudonym }])).toEqual([]);
  }
});

it("keeps a shared profile observation when server time is unavailable", () => {
  for (const received_at of [null, new Date(NaN)]) {
    const signals = evaluateBrowserSignals([accepted("a"), { ...accepted("b"), received_at }]);
    expect(signals.map(s => s.type)).toEqual(["shared_browser", "shared_browser"]);
  }
});

function connection(student_id: string, prefix: number, country: number, matched_window = "150") {
  return {
    session_id: "lab", student_id, matched_window, outcome: "accepted",
    network_pseudonym: Buffer.alloc(32, prefix),
    network_country_pseudonym: Buffer.alloc(32, country),
  };
}

const campus = connection("a", 1, 1);
const remoteExit = connection("b", 2, 2);

it.each([
  ["one account", [campus]],
  ["shared NAT", [campus, connection("b", 1, 1)]],
  ["mobile data beside campus Wi-Fi", [campus, connection("b", 2, 1)]],
  ["same prefix with inconsistent countries", [campus, connection("b", 1, 2)]],
  ["separate sessions", [campus, { ...remoteExit, session_id: "other" }]],
  ["separate generations", [campus, connection("b", 2, 2, "151")]],
  ["one account switching networks", [campus, connection("a", 2, 2)]],
  ["no pair differs on all three fields", [campus, connection("a", 2, 2), connection("b", 2, 1)]],
] as const)("skips network divergence for %s", (_, rows) => {
  expect(evaluateNetworkSignals(rows)).toEqual([]);
});

it.each(["duplicate", "stale_code", "invalid_code", "session_closed", "session_expired", "rate_limited"])(
  "excludes %s from network comparisons", outcome => {
    expect(evaluateNetworkSignals([campus, { ...remoteExit, outcome }])).toEqual([]);
  },
);

it("excludes incomplete rows and malformed pseudonyms from both counts", () => {
  const missing = [
    { ...remoteExit, matched_window: null },
    { ...remoteExit, network_pseudonym: null },
    { ...remoteExit, network_country_pseudonym: null },
    { ...remoteExit, network_pseudonym: Buffer.alloc(31) },
    { ...remoteExit, network_country_pseudonym: Buffer.alloc(33) },
  ];
  expect(evaluateNetworkSignals([campus, ...missing])).toEqual([]);
  expect(evaluateNetworkSignals([campus, ...missing, connection("c", 3, 3)])).toMatchObject([
    { accountCount: 2, countryCount: 2 },
  ]);
});

it("reports one contextual observation even for several pairs and explains possible VPN use", () => {
  const rows = [campus, connection("b", 2, 1), connection("c", 1, 2), connection("d", 3, 3), campus];
  const result = evaluateNetworkSignals(rows);
  expect(result).toEqual([{
    type: "network_divergence", session_id: "lab", matched_window: "150",
    accountCount: 4, countryCount: 3,
    observation: expect.stringMatching(/generație.*rețele.*țări diferite/),
    possibleCauses: expect.stringMatching(/VPN.*roaming/),
    limitation: expect.stringContaining("locația fizică"),
  }]);
  expect(evaluateNetworkSignals([...rows].reverse())).toEqual(result);
});

it("matches the validated generation across tolerance windows independently of receipt order", () => {
  const first = { ...campus, code_classification: "current", received_at: new Date(1509000) };
  const later = { ...remoteExit, code_classification: "previous", received_at: new Date(1511000) };
  const rows = [later, first, connection("c", 1, 1, "151"), connection("d", 2, 2, "151")];
  const result = evaluateNetworkSignals(rows);
  expect(result.map(s => s.matched_window)).toEqual(["150", "151"]);
  expect(evaluateNetworkSignals([...rows].reverse())).toEqual(result);
});
