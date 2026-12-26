import { createHash, randomBytes } from "node:crypto";
import { expect, test } from "vitest";
import { authorize, inspect } from "../app/api/diagnostics/network/check";

test("the diagnostic grants no access with a missing, invalid or expired code", () => {
  const code = randomBytes(32).toString("hex");
  const verifier = createHash("sha256").update(code).digest("hex");
  expect(authorize(undefined, verifier, 100, 1)).toBe(false);
  expect(authorize("invalid", verifier, 100, 1)).toBe(false);
  expect(authorize(randomBytes(32).toString("hex"), verifier, 100, 1)).toBe(false);
  expect(authorize(code, verifier, 100, 100)).toBe(false);
  expect(authorize(code, verifier, 100, 99)).toBe(true);
});

test("only boolean checks leave the diagnostic", () => {
  const source = new Headers({ "x-vercel-forwarded-for": "198.51.100.8", "x-vercel-ip-country": "RO" });
  expect(inspect(source)).toEqual({
    ipAvailable: true, singleIp: true, ipValid: true, countryAvailable: true, countryValid: true,
    expectedCountryMatches: true, networkPseudonymGenerated: true, countryPseudonymGenerated: true,
    testAddressAbsent: true, testCountryAbsent: true,
  });
});

test("missing and ambiguous inputs fail closed and controlled markers are detected", () => {
  expect(inspect(new Headers())).toMatchObject({
    ipAvailable: false, countryAvailable: false, ipValid: false, singleIp: false, countryValid: false,
    expectedCountryMatches: false, networkPseudonymGenerated: false, countryPseudonymGenerated: false,
  });
  const headers = new Headers({ "x-vercel-forwarded-for": "192.0.2.23", "x-vercel-ip-country": "DE" });
  expect(inspect(headers)).toMatchObject({ testAddressAbsent: false, testCountryAbsent: false, expectedCountryMatches: false });
  headers.append("x-vercel-forwarded-for", "198.51.100.4");
  expect(inspect(headers)).toMatchObject({ singleIp: false, ipValid: false, networkPseudonymGenerated: false });
});
