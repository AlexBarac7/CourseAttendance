import { expect, test } from "vitest";
import { score } from "../app/attendance/scoring";
import { classifyLocation } from "../app/attendance/location";

const building = { latitude: 0, longitude: 0 };
const campus = [
  { east: -300, north: -300 },
  { east: 300, north: -300 },
  { east: 300, north: 300 },
  { east: -300, north: 300 },
];

function reading(north: number, accuracy: number, east = 0) {
  const degreesPerMeter = 180 / (Math.PI * 6371000);
  return { latitude: north * degreesPerMeter, longitude: east * degreesPerMeter, accuracy };
}

test.each([
  [0, 5, "inside"],
  [30, 10, "inside"],
  [90, 10, "uncertainNear"],
  [100, 15, "uncertainNear"],
  [110, 10, "uncertainFar"],
  [110, 20, "uncertainFar"],
  [200, 10, "campusFar"],
  [290, 10, "uncertainCampus"],
  [310, 10, "uncertainCampus"],
  [305, 20, "uncertainCampus"],
  [311, 10, "outside"],
  [2000, 15, "outside"],
  [500, 450, "uncertainFar"],
] as const)("returns only the class at %i m with accuracy %i m", (north, accuracy, expected) => {
  expect(classifyLocation(reading(north, accuracy), building, campus)).toBe(expected);
});

test("distance uses the scheduled building", () => {
  expect(classifyLocation(reading(500, 10), reading(490, 0), campus)).toBe("inside");
});

test("uses the nearest polygon vertex beyond an edge and handles reversed winding", () => {
  expect(classifyLocation(reading(310, 12, 310), building, campus)).toBe("outside");
  expect(classifyLocation(reading(310, 15, 310), building, [...campus].reverse())).toBe("uncertainCampus");
});

test("honors a concave campus boundary", () => {
  const polygon = [...campus.slice(0, 3), { east: 0, north: 150 }, campus[3]];
  expect(classifyLocation(reading(250, 5), building, polygon)).toBe("outside");
});

test("refusal and technical failure provide no reading", () => {
  expect(classifyLocation(null, building, campus)).toBe("unavailable");
});

test("invalid inputs cannot produce an outside-campus warning", () => {
  expect(classifyLocation(reading(500, -1), building, campus)).toBe("unavailable");
  expect(classifyLocation(reading(500, NaN), building, campus)).toBe("unavailable");
  expect(classifyLocation({ ...reading(500, 5), latitude: 91 }, building, campus)).toBe("unavailable");
  expect(classifyLocation(reading(500, 5), building, [])).toBe("unavailable");
  expect(classifyLocation(reading(500, 5), building, campus.slice(0, 2))).toBe("unavailable");
});

test.each([
  [305, "uncertainCampus", 60],
  [500, "outside", 90],
] as const)("combines a synthetic reading at %i m with a shared profile", (north, key, total) => {
  const classification = classifyLocation(reading(north, 10), building, campus);
  const result = score(["shared_browser"], [], classification);
  expect(result.total).toBe(total);
  expect(result.contributions.map((item) => item.key)).toEqual(["shared_browser", key]);
});
