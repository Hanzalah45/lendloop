// n8n Code node: "Verify signature"
// Checks the HMAC signature Convex put on the loan event, rejects stale or tampered
// requests, and passes on only the fields the notification needs.
const crypto = require("crypto");

const TOLERANCE_SECONDS = 300;
const secret = $env.LENDLOOP_OUTBOUND_SIGNING_SECRET;
if (!secret) throw new Error("LENDLOOP_OUTBOUND_SIGNING_SECRET is not set");

const item = $input.first();
const headers = item.json.headers || {};

// Convex sends compact JSON.stringify output of plain string fields, so
// re-serialising the parsed body gives back the exact bytes that were signed.
const raw = JSON.stringify(item.json.body);

const signature = headers["x-lendloop-signature"] || "";
const timestamp = headers["x-lendloop-timestamp"] || "";

function reject(reason) {
  return [{ json: { valid: false, reason } }];
}

const ts = Number(timestamp);
if (!signature || !Number.isInteger(ts)) return reject("missing_headers");
if (Math.abs(Math.floor(Date.now() / 1000) - ts) > TOLERANCE_SECONDS)
  return reject("stale_timestamp");

const expected =
  "sha256=" +
  crypto
    .createHmac("sha256", secret)
    .update(ts + "." + raw)
    .digest("hex");
const a = Buffer.from(expected);
const b = Buffer.from(signature);
if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return reject("bad_signature");

const body = JSON.parse(raw);
return [
  {
    json: {
      valid: true,
      idempotencyKey: body.idempotencyKey,
      event: body.event,
      recipientFirstName: body.recipient.firstName,
      recipientEmail: body.recipient.email,
      recipientRole: body.recipient.role,
      otherPartyFirstName: body.otherPartyFirstName,
      toolName: body.toolName,
      startDate: body.startDate,
      endDate: body.endDate,
    },
  },
];
