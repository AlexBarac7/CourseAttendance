export const rotation = 10_000;

export function counterAt(time: number) {
  const counter = new Uint8Array(8);
  new DataView(counter.buffer).setBigInt64(0, BigInt(Math.floor(time / rotation)));
  return counter;
}

export function digits(digest: Uint8Array) {
  const offset = digest[31] & 15;
  const value = new DataView(digest.buffer, digest.byteOffset, digest.byteLength).getUint32(offset) & 0x7fffffff;
  return String(value % 1_000_000).padStart(6, "0");
}

export async function localCode(key: CryptoKey, time: number) {
  const digest = await crypto.subtle.sign("HMAC", key, counterAt(time));
  return digits(new Uint8Array(digest));
}

export function sessionTime(anchor: { serverTime: number; savedAt: number }, now: number) {
  return now < anchor.savedAt ? null : anchor.serverTime + now - anchor.savedAt;
}
