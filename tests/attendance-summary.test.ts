import { expect, test } from "vitest";
import { summarizeAttendance, summarizeMeetings } from "../app/attendance/summary";

test("an active or reopened session cannot finalize the student's situation", () => {
  const entries = [
    { status: "present", held: true, active: true },
    { status: "open", held: false, active: true },
  ] as const;
  expect(summarizeMeetings([...entries], 0)).toMatchObject({
    held: 1, recognized: 1, minimum: 1, situation: "undetermined",
  });
  expect(summarizeMeetings([entries[0]], 0, { held: 2, incomplete: true }))
    .toMatchObject({ held: 2, minimum: 2, situation: "undetermined" });
});

test("the subgroup threshold is independent of the student's percentage denominator", () => {
  const statuses = [...Array(10).fill("present"), "late", "late", "excused", "unregistered"];
  expect(summarizeAttendance(statuses, 1, { held: 14, final: true })).toMatchObject({
    held: 14, minimum: 13, recognized: 13, present: 12, late: 2, total: 13,
    percentage: 100, unregistered: 1, situation: "undetermined",
  });
  expect(summarizeAttendance(statuses.slice(0, 13), 1, { held: 13, final: true }))
    .toMatchObject({ minimum: 12, situation: "met" });
  expect(summarizeAttendance(statuses.slice(0, 13), 2, { held: 13, final: false }))
    .toMatchObject({ minimum: 11, situation: "current" });
});

test("a shortfall is final only with a confirmed policy and a complete period", () => {
  const statuses = ["present", "absent", "absent"];
  expect(summarizeAttendance(statuses, 1, { held: 3, final: false }).situation).toBe("current");
  expect(summarizeAttendance(statuses, 1, { held: 3, final: true }).situation).toBe("unmet");
  expect(summarizeAttendance(statuses, null, { held: 3, final: true }))
    .toMatchObject({ minimum: null, situation: "undetermined" });
  expect(summarizeAttendance([], 1, { held: 0, final: true }).situation).toBe("undetermined");
});

test("one permitted absence moves directly from good to limit reached", () => {
  expect(summarizeAttendance(["present", "excused", "late"], 1)).toMatchObject({ present: 2, excused: 1, total: 3, percentage: 100, warning: { index: 0 } });
  expect(summarizeAttendance(["present", "absent"], 1).warning).toEqual({ index: 2, label: "Limită atinsă" });
  expect(summarizeAttendance(["absent", "absent"], 1).warning?.index).toBe(3);
});
test("unresolved and open meetings do not change attendance denominator", () => {
  expect(summarizeAttendance(["present", "absent", "unregistered", "open"], 2)).toMatchObject({ total: 2, unregistered: 1, percentage: 50, warning: { index: 1, label: "Atenție" } });
  expect(summarizeAttendance(["unregistered"], null)).toMatchObject({ total: 0, percentage: null, warning: null });
});

test("late arrivals remain visible while excuses count toward the same attendance total", () => {
  expect(summarizeAttendance(["present", "late", "excused", "absent"], 2)).toMatchObject({
    present: 2, late: 1, excused: 1, absent: 1, total: 4, percentage: 75,
  });
});

test("percentages round consistently and an unconfirmed allowance produces no warning", () => {
  expect(summarizeAttendance(["excused", "absent", "absent"], null)).toMatchObject({
    total: 3, percentage: 33.33, warning: null,
  });
  expect(summarizeAttendance([], 1)).toMatchObject({ total: 0, percentage: null, warning: { index: 0 } });
  expect(summarizeAttendance(["absent"], 3).warning).toEqual({ index: 0, label: "Situație bună" });
});

test("clarification stays out of totals, percentage and threshold decisions", () => {
  expect(summarizeAttendance(["present", "absent", "clarification"], 1, { held: 3, final: true }))
    .toMatchObject({ present: 1, absent: 1, total: 2, percentage: 50, situation: "undetermined", warning: null, minimum: null });
});
