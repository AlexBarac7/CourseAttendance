import { createHmac } from "node:crypto";
import { isIP } from "node:net";

// Assigned ISO 3166-1 alpha-2 codes (iso-codes 3166-1 snapshot).
const countries = new Set(`
AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS
BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE
EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM
HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC
LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA
NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW
SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO
TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW
`.trim().split(/\s+/));

// D-018: never forward client-controlled headers into the synthetic evaluator.
export function syntheticNetworkHeaders(): Headers | null {
  if (process.env.SYNTHETIC_ATTENDANCE_NETWORK !== "1" || process.env.VERCEL ||
      !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(process.env.SUPABASE_URL ?? "")) return null;

  return new Headers({ "x-vercel-forwarded-for": "192.0.2.1", "x-vercel-ip-country": "RO" });
}

function networkPrefix(address: string) {
  if (address.includes("%")) return null; // Reject scoped IPv6 addresses.
  const family = isIP(address);
  if (family === 4) return address.slice(0, address.lastIndexOf(".")) + ".0/24";
  if (family !== 6) return null;

  // URL normalizes case, leading zeros and embedded IPv4 to hexadecimal.
  const host = new URL("http://[" + address + "]").hostname.slice(1, -1);
  const [left, right] = host.split("::");
  const head = left ? left.split(":") : [];
  const tail = right ? right.split(":") : [];
  const words = [...head, ...Array(8 - head.length - tail.length).fill("0"), ...tail];
  if (words.slice(0, 6).join(":") === "0:0:0:0:0:ffff") {
    const high = parseInt(words[6], 16);
    return [high >> 8, high & 255, parseInt(words[7], 16) >> 8, 0].join(".") + "/24";
  }
  return words.slice(0, 4).join(":") + "::/64";
}

export function networkPseudonyms(key: Buffer, session: string, source: Headers | null) {
  const prefix = networkPrefix(source?.get("x-vercel-forwarded-for") ?? "");
  const rawCountry = source?.get("x-vercel-ip-country") ?? "";
  const country = /^[A-Za-z]{2}$/.test(rawCountry) ? rawCountry.toUpperCase() : "";
  const digest = (label: string, value: string) =>
    createHmac("sha256", key).update(label + ":" + session + ":" + value).digest();
  return {
    network: prefix ? digest("network", prefix) : null,
    country: countries.has(country) ? digest("network-country", country) : null,
  };
}
