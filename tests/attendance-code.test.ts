import { expect, it } from "vitest";
import { codeAt, validCode, arrival } from "../app/attendance/code";

const key = Buffer.alloc(32, 7);
const token = codeAt(key, 20000);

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
