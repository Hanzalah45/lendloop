import { describe, expect, it } from "vitest";
import { signPayload, verifySignature } from "../../convex/lib/signing";

const secret = "test-secret";
const body = JSON.stringify({ loanId: "abc", status: "sent" });
const now = 1_800_000_000;

describe("signPayload", () => {
  it("matches a known HMAC-SHA256 vector", async () => {
    // printf '1800000000.{"a":1}' | openssl dgst -sha256 -hmac test-secret
    const sig = await signPayload(secret, '{"a":1}', now);
    expect(sig).toBe("sha256=fd0477e9ec1e4d22c67d1989918181dfecfc9bdaec888e8a1b1d7890869b30e6");
  });

  it("changes with the body, timestamp and secret", async () => {
    const sig = await signPayload(secret, '{"a":1}', now);
    expect(sig).not.toBe(await signPayload(secret, '{"a":2}', now));
    expect(sig).not.toBe(await signPayload(secret, '{"a":1}', now + 1));
    expect(sig).not.toBe(await signPayload("other", '{"a":1}', now));
  });
});

describe("verifySignature", () => {
  const verify = async (overrides: Partial<Parameters<typeof verifySignature>[0]> = {}) =>
    verifySignature({
      secret,
      body,
      signature: await signPayload(secret, body, now),
      timestamp: String(now),
      nowSeconds: now,
      ...overrides,
    });

  it("accepts a fresh, correctly signed body", async () => {
    expect(await verify()).toEqual({ ok: true });
  });

  it("accepts small clock drift inside the tolerance", async () => {
    expect(await verify({ nowSeconds: now + 299 })).toEqual({ ok: true });
    expect(await verify({ nowSeconds: now - 299 })).toEqual({ ok: true });
  });

  it("rejects replays outside the tolerance", async () => {
    expect(await verify({ nowSeconds: now + 301 })).toEqual({
      ok: false,
      reason: "stale_timestamp",
    });
  });

  it("rejects timestamps from the future, not only old ones", async () => {
    expect(await verify({ nowSeconds: now - 301 })).toEqual({
      ok: false,
      reason: "stale_timestamp",
    });
  });

  it("rejects a tampered body", async () => {
    expect(await verify({ body: body.replace("sent", "failed") })).toEqual({
      ok: false,
      reason: "bad_signature",
    });
  });

  it("rejects the wrong secret", async () => {
    expect(await verify({ secret: "nope" })).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("rejects missing or malformed headers", async () => {
    expect(await verify({ signature: null })).toEqual({ ok: false, reason: "missing_headers" });
    expect(await verify({ timestamp: null })).toEqual({ ok: false, reason: "missing_headers" });
    expect(await verify({ timestamp: "abc" })).toEqual({ ok: false, reason: "stale_timestamp" });
  });
});
