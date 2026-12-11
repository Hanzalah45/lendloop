/**
 * HMAC-SHA256 request signing shared by both directions of the n8n integration.
 *
 * Signature = hex(HMAC(secret, `${timestamp}.${rawBody}`)), sent as
 *   X-LendLoop-Timestamp: <unix seconds>
 *   X-LendLoop-Signature: sha256=<hex>
 *
 * Including the timestamp in the signed string, plus a short tolerance window,
 * stops a captured request from being replayed later.
 */

export const SIGNATURE_HEADER = "X-LendLoop-Signature";
export const TIMESTAMP_HEADER = "X-LendLoop-Timestamp";
export const DEFAULT_TOLERANCE_SECONDS = 300;

const encoder = new TextEncoder();

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function signPayload(
  secret: string,
  body: string,
  timestamp: number,
): Promise<string> {
  return `sha256=${await hmacHex(secret, `${timestamp}.${body}`)}`;
}

/** Constant-time compare so the check does not leak how many characters matched. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export type VerifyResult =
  { ok: true } | { ok: false; reason: "missing_headers" | "stale_timestamp" | "bad_signature" };

export async function verifySignature(opts: {
  secret: string;
  body: string;
  signature: string | null;
  timestamp: string | null;
  nowSeconds: number;
  toleranceSeconds?: number;
}): Promise<VerifyResult> {
  const { secret, body, signature, timestamp, nowSeconds } = opts;
  const tolerance = opts.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS;
  if (!signature || !timestamp) return { ok: false, reason: "missing_headers" };

  const ts = Number(timestamp);
  if (!Number.isInteger(ts) || Math.abs(nowSeconds - ts) > tolerance) {
    return { ok: false, reason: "stale_timestamp" };
  }

  const expected = await signPayload(secret, body, ts);
  return safeEqual(expected, signature) ? { ok: true } : { ok: false, reason: "bad_signature" };
}
