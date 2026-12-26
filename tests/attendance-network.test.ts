import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import { networkPseudonyms, syntheticNetworkHeaders } from "../app/attendance/network";

const key = randomBytes(32);
const session = randomUUID();
function sample(ip: string, country = "RO", id = session) {
  return networkPseudonyms(key, id, new Headers({
    "x-vercel-forwarded-for": ip, "x-vercel-ip-country": country,
  }));
}

test("IPv4 /24 and mapped IPv6 share one canonical prefix", () => {
  const first = sample("192.0.2.1");
  expect(first.network).toHaveLength(32);
  expect(first.country).toHaveLength(32);
  expect(first).toEqual(sample("192.0.2.254", "ro"));
  expect(first).toEqual(sample("::ffff:192.0.2.1"));
  expect(first).toEqual(sample("::FFFF:c000:201"));
  const mobile = sample("198.51.100.1");
  expect(first.network).not.toEqual(mobile.network);
  expect(first.country).toEqual(mobile.country);
});

test("IPv6 /64 handles compression, leading zeros and a dotted tail", () => {
  const first = sample("2001:0DB8:0:1:0:0:0:1");
  expect(first.network).toHaveLength(32);
  expect(first).toEqual(sample("2001:db8:0:1::1"));
  expect(first).toEqual(sample("2001:db8:0:1::192.0.2.7"));
  expect(first.network).not.toEqual(sample("2001:db8:0:2::1").network);
  expect(sample("2001:db8::1")).toEqual(sample("2001:db8:0:0:ffff::1"));
  expect(sample("2001:db8::1").network).not.toEqual(first.network);
});

test("country, prefix and session are separate inputs", () => {
  const first = sample("192.0.2.1");
  const other = sample("192.0.2.1", "DE");
  const later = sample("192.0.2.1", "RO", randomUUID());
  expect(first.country).not.toEqual(other.country);
  expect(first.network).toEqual(other.network);
  expect(first.network).not.toEqual(later.network);
  expect(first.country).not.toEqual(later.country);
  expect(first.network).toEqual(createHmac("sha256", key).update("network:" + session + ":192.0.2.0/24").digest());
  expect(first.country).toEqual(createHmac("sha256", key).update("network-country:" + session + ":RO").digest());
});

test.each(["", "bad", "192.0.2.1:80", "192.0.2.1, 198.51.100.2", "fe80::1%eth0", "999.1.1.1"])(
  "unusable address %s cannot identify a network", ip => expect(sample(ip).network).toBeNull(),
);

test.each(["", "ZZ", "EU", "Romania", "RO, DE", "XX"])("rejects unassigned or invalid country %s", value => {
  const result = sample("192.0.2.2", value);
  expect(result.country).toBeNull();
  expect(result.network).toHaveLength(32);
});

test("missing and unrelated forwarding headers yield no evidence", () => {
  for (const source of [null, new Headers(), new Headers({ "x-forwarded-for": "192.0.2.1", "x-real-ip": "192.0.2.1" })]) {
    expect(networkPseudonyms(key, session, source)).toEqual({ network: null, country: null });
  }
});

test("only explicit local test runs get the server fixture", () => {
  try {
    vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("SYNTHETIC_ATTENDANCE_NETWORK", undefined);
    expect(syntheticNetworkHeaders()).toBeNull();
    vi.stubEnv("SYNTHETIC_ATTENDANCE_NETWORK", "1");
    expect(networkPseudonyms(key, session, syntheticNetworkHeaders())).toEqual(sample("192.0.2.1"));
    vi.stubEnv("VERCEL", "1");
    expect(syntheticNetworkHeaders()).toBeNull();
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("SUPABASE_URL", "https://localhost.example.com");
    expect(syntheticNetworkHeaders()).toBeNull();
  } finally {
    vi.unstubAllEnvs();
  }
});

test("ambiguous Vercel inputs cannot supply network evidence", () => {
  const headers = new Headers();
  for (const [ip, country] of [["192.0.2.23", "DE"], ["198.51.100.8", "RO"]]) {
    headers.append("x-vercel-forwarded-for", ip);
    headers.append("x-vercel-ip-country", country);
  }
  expect(networkPseudonyms(key, session, headers)).toEqual({ network: null, country: null });
});
