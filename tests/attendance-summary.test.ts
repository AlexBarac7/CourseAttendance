import { expect, test } from "vitest";
import { summarizeAttendance } from "../app/attendance/summary";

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
