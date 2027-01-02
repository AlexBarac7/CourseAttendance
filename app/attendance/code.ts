import { createHmac, timingSafeEqual } from "node:crypto";

import { counterAt, digits, rotation } from "./local-code";
export { rotation };

export function codeAt(key: Buffer, time: number) {
  return digits(createHmac("sha256", key).update(counterAt(time)).digest());
}

export function validCode(key: Buffer, code: string, received: number) {
  if (!/^\d{6}$/.test(code)) return false;
  return [-rotation, 0, rotation]
    .map((offset) => timingSafeEqual(Buffer.from(code), Buffer.from(codeAt(key, received + offset))))
    .includes(true);
}

export function classifyCode(
  key: Buffer,
  code: string,
  received: number,
): "current" | "previous" | "next" | "stale" | "invalid" {
  if (!/^\d{6}$/.test(code)) return "invalid";
  const input = Buffer.from(code);
  const [current, previous, next, stale] = [0, -rotation, rotation, -2 * rotation].map(
    (offset) => timingSafeEqual(input, Buffer.from(codeAt(key, received + offset))),
  );
  if (current) return "current";
  if (previous) return "previous";
  if (next) return "next";
  // A match two windows back says nothing about intent.
  return stale ? "stale" : "invalid";
}

export function arrival(start: number, received: number) {
  return received - start > 600_000 ? "late" : "present";
}
