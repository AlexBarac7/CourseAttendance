import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { networkPseudonyms } from "../../../attendance/network";

export function authorize(code: unknown, verifier: string, expires: number, now: number) {
  if (now >= expires || typeof code !== "string" || !/^[0-9a-f]{64}$/.test(code)) return false;
  return timingSafeEqual(createHash("sha256").update(code).digest(), Buffer.from(verifier, "hex"));
}

export function inspect(headers: Headers) {
  const ip = headers.get("x-vercel-forwarded-for") ?? "";
  const country = (headers.get("x-vercel-ip-country") ?? "").toUpperCase();
  const values = networkPseudonyms(randomBytes(32), randomUUID(), headers);
  return {
    ipAvailable: Boolean(ip),
    singleIp: Boolean(ip) && !ip.includes(","),
    ipValid: isIP(ip) !== 0 && !ip.includes("%"),
    countryAvailable: Boolean(country),
    countryValid: values.country !== null,
    expectedCountryMatches: country === "RO",
    networkPseudonymGenerated: values.network?.length === 32,
    countryPseudonymGenerated: values.country?.length === 32,
    testAddressAbsent: !ip.includes("192.0.2.23"),
    testCountryAbsent: !country.includes("DE"),
  };
}
