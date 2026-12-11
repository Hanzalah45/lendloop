// n8n Code node: "Verify response and split"
// Convex signs its responses with the outbound secret. If the signature does not match,
// stop the run (the error workflow picks it up) instead of emailing on untrusted data.
const crypto = require("crypto");

const TOLERANCE_SECONDS = 300;
const secret = $env.LENDLOOP_OUTBOUND_SIGNING_SECRET;
if (!secret) throw new Error("LENDLOOP_OUTBOUND_SIGNING_SECRET is not set");

const res = $input.first().json;
const headers = res.headers || {};
const raw = typeof res.body === "string" ? res.body : JSON.stringify(res.body);
const signature = headers["x-lendloop-signature"] || "";
const ts = Number(headers["x-lendloop-timestamp"]);

if (!signature || !Number.isInteger(ts)) throw new Error("Overdue response is not signed");
if (Math.abs(Math.floor(Date.now() / 1000) - ts) > TOLERANCE_SECONDS) {
  throw new Error("Overdue response timestamp is stale");
}
const expected =
  "sha256=" +
  crypto
    .createHmac("sha256", secret)
    .update(ts + "." + raw)
    .digest("hex");
const a = Buffer.from(expected);
const b = Buffer.from(signature);
if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
  throw new Error("Overdue response signature mismatch");
}

const data = JSON.parse(raw);
return data.loans.map((loan) => ({
  json: {
    reminderDate: data.asOf,
    loanId: loan.loanId,
    borrowerFirstName: loan.borrowerFirstName,
    borrowerEmail: loan.borrowerEmail,
    toolName: loan.toolName,
    endDate: loan.endDate,
    daysOverdue: loan.daysOverdue,
  },
}));
