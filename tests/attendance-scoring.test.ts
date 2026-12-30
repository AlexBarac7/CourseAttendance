import { expect, test } from "vitest";
import { score, priority, repeatedInvalid, falsePositiveRate, locationPoints } from "../app/attendance/scoring";

test.each([
  [0, 0],
  [19, 0],
  [20, 1],
  [49, 1],
  [50, 2],
  [74, 2],
  [75, 3],
  [100, 3],
  [101, 3],
])("priority for %i", (n, index) => expect(priority(n).index).toBe(index));

test("only fixed location weights are defined", () => {
  expect(locationPoints).toEqual({
    unavailable: 0,
    inside: 0,
    uncertainNear: 0,
    uncertainFar: 20,
    campusFar: 20,
    outside: 50,
  });
});

test("deduplicate, cap, retain all contributions and ignore session context", () => {
  const keys = ["shared_browser", "rapid_check_in", "stale_code", "invalid_code"] as const;
  expect(score([]).total).toBe(0);
  expect(score([...keys, ...keys])).toEqual(score([...keys].reverse()));
  expect(score(keys)).toMatchObject({ raw: 85, total: 85, pending: true });
  expect(score(keys, [], "outside")).toMatchObject({ raw: 135, total: 100 });
  expect(score(keys, [], "campusFar").raw).toBe(105);
  expect(score(["shared_browser", "rapid_check_in"]).total).toBe(60);
  expect(score(["stale_code", "invalid_code"]).total).toBe(25);
});

test("dismissal excludes old signals, reopening follows the new priority alone", () => {
  const old = ["shared_browser"] as const;
  expect(score(old, old)).toMatchObject({ total: 0, pending: false });
  expect(score([...old, "stale_code"], old)).toMatchObject({ total: 10, pending: false });
  expect(score([...old, "rapid_check_in"], old)).toMatchObject({ total: 20, pending: true });
});

test("sliding server time window excludes retries and other outcomes", () => {
  const row = (n: number, id = String(n), outcome = "invalid_code") => ({
    received_at: new Date(n),
    submission_id: id,
    outcome,
  });
  const first = [row(0), row(100), row(11, "0"), row(20, "20", "stale_code"), row(21, "21", "rate_limited")];
  expect(repeatedInvalid(first)).toBe(false);
  expect(repeatedInvalid([...first, row(60001)])).toBe(false);
  expect(repeatedInvalid([...first, row(60000)].reverse())).toBe(true);
  expect(repeatedInvalid([...first, row(60001), row(60100)])).toBe(true);
});

test("rates require eligible verified cases, including unflagged ones", () => {
  expect(falsePositiveRate([])).toBeNull();
  expect(falsePositiveRate(["falsePositive", "clear", "unverified", "trial", "ineligible"])).toBe(50);
});

test("pilot details report counts, distinguish zero percent and no observations", async () => {
  const { rateLabel } = await import("../app/attendance/scoring");
  expect(rateLabel([])).toBe("Date indisponibile");
  expect(rateLabel(["clear", "trial"])).toBe("0% (0/1)");
  expect(rateLabel(["falsePositive", "clear", "unverified"])).toBe("50% (1/2)");
});

test.each([
  ["unavailable", 0],
  ["inside", 0],
  ["uncertainNear", 0],
  ["uncertainFar", 20],
  ["campusFar", 20],
  ["outside", 50],
] as const)("synthetic %s explains its exact contribution", (classification, points) => {
  const result = score(["shared_browser"], [], classification);
  expect(result.contributions).toContainEqual({ key: classification, points });
  expect(result.raw).toBe(result.contributions.reduce((sum, item) => sum + item.points, 0));
  expect(result.total).toBe(40 + points);
});

test("dismissed location evidence cannot add points on replay", () => {
  expect(score([], ["outside"], "outside").total).toBe(0);
  expect(score(["shared_browser"], ["outside"], "outside").total).toBe(40);
  expect(score([]).contributions).toEqual([]);
});

test("campus uncertainty adds one dismissible contribution and preserves the cap", () => {
  const result = score(["shared_browser"], [], "uncertainCampus");
  expect(result.total).toBe(60);
  expect(result.contributions).toContainEqual({ key: "uncertainCampus", points: 20 });
  expect(score([], ["uncertainCampus"], "uncertainCampus").total).toBe(0);
  expect(score(["shared_browser", "rapid_check_in", "invalid_code", "stale_code"], [], "uncertainCampus").total).toBe(100);
});
