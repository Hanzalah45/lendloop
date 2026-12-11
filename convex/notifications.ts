import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { loanStatus } from "./lib/validators";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, signPayload } from "./lib/signing";

/** Delay before attempt N+1, in ms. Four tries over roughly 36 minutes. */
export const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 30 * 60_000];
const REQUEST_TIMEOUT_MS = 10_000;

export const sendLoanEvent = internalAction({
  args: { loanId: v.id("loans"), status: loanStatus, attempt: v.number() },
  handler: async (ctx, { loanId, status, attempt }) => {
    const url = process.env.N8N_LOAN_EVENTS_URL;
    const secret = process.env.OUTBOUND_SIGNING_SECRET;
    if (!url || !secret) {
      console.warn(
        "Loan event not sent: N8N_LOAN_EVENTS_URL or OUTBOUND_SIGNING_SECRET is not set.",
      );
      return;
    }

    const payload = await ctx.runQuery(internal.automation.loanEventPayload, { loanId, status });
    if (!payload) return; // Loan was deleted (cancelled) before we got here. Nothing to say.

    const body = JSON.stringify(payload);
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = await signPayload(secret, body, timestamp);

    let failure: string | null = null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [SIGNATURE_HEADER]: signature,
          [TIMESTAMP_HEADER]: String(timestamp),
          "Idempotency-Key": payload.idempotencyKey,
        },
        body,
        signal: controller.signal,
      });
      if (!res.ok) failure = `n8n responded ${res.status}`;
    } catch (err) {
      failure = err instanceof Error ? err.message : "network error";
    } finally {
      clearTimeout(timer);
    }

    if (!failure) {
      await ctx.runMutation(internal.automation.recordEvent, {
        loanId,
        kind: "request_notification",
        status: "sent",
        idempotencyKey: payload.idempotencyKey,
      });
      return;
    }

    const delay = RETRY_DELAYS_MS[attempt - 1];
    if (delay !== undefined) {
      console.warn(
        `Loan event ${payload.idempotencyKey} failed (${failure}), retry ${attempt + 1} in ${delay / 1000}s`,
      );
      await ctx.scheduler.runAfter(delay, internal.notifications.sendLoanEvent, {
        loanId,
        status,
        attempt: attempt + 1,
      });
      return;
    }

    // Out of retries: make the failure visible in the app instead of failing silently.
    await ctx.runMutation(internal.automation.recordEvent, {
      loanId,
      kind: "request_notification",
      status: "failed",
      idempotencyKey: payload.idempotencyKey,
      detail: failure,
    });
  },
});
