import { expect, test } from "vitest";
import { correctionStatus, countsAsPresent } from "../app/attendance/correction";

test("only effective attendance counts as presence", () => {
  expect(
    ["late", "present", "absent", null].map((s) => countsAsPresent(s as "late" | "present" | "absent" | null)),
  ).toEqual([true, true, false, false]);
});
test("manual history distinguishes an implied absence from missing membership", () => {
  expect(correctionStatus(null, true, false)).toBe("unregistered");
  expect(correctionStatus(null, false, true)).toBe("unregistered");
  expect(correctionStatus(null, false, false)).toBe("absent");
  expect(correctionStatus("late", false, false)).toBe("late");
});
