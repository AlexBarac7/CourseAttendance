import { createHmac, timingSafeEqual } from "node:crypto";

export const rotation = 10_000;

export function codeAt(key: Buffer, time: number) {
  const counter = Buffer.alloc(8);
  counter.writeBigInt64BE(BigInt(Math.floor(time / rotation)));
  const digest = createHmac("sha256", key).update(counter).digest();
  const value = digest.readUInt32BE(digest[31] & 15) & 0x7fffffff;
  return String(value % 1_000_000).padStart(6, "0");
}

export function validCode(key: Buffer, code: string, received: number) {
  if (!/^\d{6}$/.test(code)) return false;
  return [-rotation, 0, rotation]
    .map((offset) => timingSafeEqual(Buffer.from(code), Buffer.from(codeAt(key, received + offset))))
    .includes(true);
}

export function arrival(start: number, received: number) {
  return received - start > 600_000 ? "late" : "present";
}
