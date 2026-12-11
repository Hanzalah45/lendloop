import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { isIsoDate, toIsoDate } from "./lib/dates";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, signPayload, verifySignature } from "./lib/signing";

/**
 * Endpoints called by n8n. Every request must carry a valid HMAC signature made with
 * INBOUND_SIGNING_SECRET. Every response is signed with OUTBOUND_SIGNING_SECRET so n8n
 * can check the data really came from us. Two secrets, one per direction.
 */

const http = httpRouter();
const MAX_BODY_BYTES = 16 * 1024;

async function signedJson(data: unknown, status = 200): Promise<Response> {
  const body = JSON.stringify(data);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const secret = process.env.OUTBOUND_SIGNING_SECRET;
  if (secret) {
    const ts = Math.floor(Date.now() / 1000);
    headers[SIGNATURE_HEADER] = await signPayload(secret, body, ts);
    headers[TIMESTAMP_HEADER] = String(ts);
  }
  return new Response(body, { status, headers });
}

/** Reads and authenticates the body. Returns parsed JSON or an error response. */
async function readVerified(
  request: Request,
): Promise<{ data: Record<string, unknown> } | { error: Response }> {
  const secret = process.env.INBOUND_SIGNING_SECRET;
  if (!secret) return { error: await signedJson({ error: "not_configured" }, 503) };

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return { error: await signedJson({ error: "too_large" }, 413) };

  const check = await verifySignature({
    secret,
    body: raw,
    signature: request.headers.get(SIGNATURE_HEADER),
    timestamp: request.headers.get(TIMESTAMP_HEADER),
    nowSeconds: Math.floor(Date.now() / 1000),
  });
  if (!check.ok) return { error: await signedJson({ error: check.reason }, 401) };

  try {
    const data: unknown = JSON.parse(raw || "{}");
    if (typeof data !== "object" || data === null || Array.isArray(data)) throw new Error();
    return { data: data as Record<string, unknown> };
  } catch {
    return { error: await signedJson({ error: "invalid_json" }, 400) };
  }
}

http.route({
  path: "/automation/overdue-loans",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const parsed = await readVerified(request);
    if ("error" in parsed) return parsed.error;

    const asOf = parsed.data.asOf;
    const today = typeof asOf === "string" && isIsoDate(asOf) ? asOf : toIsoDate(Date.now());
    const loans = await ctx.runQuery(internal.automation.overdueLoans, { today });
    return await signedJson({ asOf: today, loans });
  }),
});

http.route({
  path: "/automation/reminders",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const parsed = await readVerified(request);
    if ("error" in parsed) return parsed.error;

    const { loanId, reminderDate, status, detail } = parsed.data;
    if (
      typeof loanId !== "string" ||
      typeof reminderDate !== "string" ||
      (status !== "sent" && status !== "failed")
    ) {
      return await signedJson({ error: "invalid_body" }, 400);
    }

    const result = await ctx.runMutation(internal.automation.recordReminder, {
      loanId,
      reminderDate,
      status,
      detail: typeof detail === "string" ? detail : undefined,
    });
    return await signedJson(result, result.ok ? 200 : 422);
  }),
});

http.route({
  path: "/automation/errors",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const parsed = await readVerified(request);
    if ("error" in parsed) return parsed.error;

    const { executionId, workflow, node, message } = parsed.data;
    if (typeof executionId !== "string" && typeof executionId !== "number") {
      return await signedJson({ error: "invalid_body" }, 400);
    }
    // Reads as "Workflow / Node: message" in the admin view.
    const where = [workflow, node].filter((p) => typeof p === "string").join(" / ");
    const detail = [where, typeof message === "string" ? message : ""].filter(Boolean).join(": ");

    const result = await ctx.runMutation(internal.automation.recordEvent, {
      kind: "workflow_error",
      status: "failed",
      idempotencyKey: `n8n-error:${String(executionId)}`,
      detail,
    });
    return await signedJson({ ok: true, duplicate: result.duplicate });
  }),
});

export default http;
