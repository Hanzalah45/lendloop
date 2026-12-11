import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signPayload, verifySignature } from "../../convex/lib/signing";
import { runCodeNode } from "./run-code-node";

const OUTBOUND = "outbound-secret";
const INBOUND = "inbound-secret";
const env = {
  LENDLOOP_OUTBOUND_SIGNING_SECRET: OUTBOUND,
  LENDLOOP_INBOUND_SIGNING_SECRET: INBOUND,
};
const NOW = new Date("2026-06-13T09:00:00Z");
const nowSeconds = () => Math.floor(Date.now() / 1000);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// Exactly what convex/automation.ts loanEventPayload produces.
const loanEvent = {
  event: "loan.requested",
  idempotencyKey: "loan-event:k57abc:requested",
  loanId: "k57abc",
  recipient: { firstName: "Ada", email: "ada@example.com", role: "owner" },
  otherPartyFirstName: "Ben",
  toolName: "Cordless drill",
  startDate: "2026-06-14",
  endDate: "2026-06-15",
  status: "requested",
};

/** Simulates n8n's Webhook node output for a request Convex signed. */
async function webhookItem(
  body: unknown,
  opts: { secret?: string; ts?: number; tamper?: boolean } = {},
) {
  const raw = JSON.stringify(body);
  const ts = opts.ts ?? nowSeconds();
  const signature = await signPayload(opts.secret ?? OUTBOUND, raw, ts);
  const parsed = JSON.parse(raw);
  if (opts.tamper) parsed.recipient.email = "attacker@example.com";
  return {
    json: {
      headers: { "x-lendloop-signature": signature, "x-lendloop-timestamp": String(ts) },
      body: parsed,
    },
  };
}

describe("verify-loan-event", () => {
  it("accepts a payload signed by Convex and keeps only what the message needs", async () => {
    const [out] = await runCodeNode("verify-loan-event", [await webhookItem(loanEvent)], env);
    expect(out.json).toEqual({
      valid: true,
      idempotencyKey: loanEvent.idempotencyKey,
      event: "loan.requested",
      recipientFirstName: "Ada",
      recipientEmail: "ada@example.com",
      recipientRole: "owner",
      otherPartyFirstName: "Ben",
      toolName: "Cordless drill",
      startDate: "2026-06-14",
      endDate: "2026-06-15",
    });
  });

  it.each([
    ["tampered body", { tamper: true }, "bad_signature"],
    ["wrong secret", { secret: "guess" }, "bad_signature"],
    ["replayed request", { ts: Math.floor(NOW.getTime() / 1000) - 3600 }, "stale_timestamp"],
  ])("rejects a %s", async (_label, opts, reason) => {
    const [out] = await runCodeNode("verify-loan-event", [await webhookItem(loanEvent, opts)], env);
    expect(out.json).toEqual({ valid: false, reason });
  });

  it("rejects missing headers", async () => {
    const [out] = await runCodeNode(
      "verify-loan-event",
      [{ json: { headers: {}, body: loanEvent } }],
      env,
    );
    expect(out.json).toEqual({ valid: false, reason: "missing_headers" });
  });

  it("fails loudly when the secret is not configured", async () => {
    await expect(
      runCodeNode("verify-loan-event", [await webhookItem(loanEvent)], {}),
    ).rejects.toThrow(/LENDLOOP_OUTBOUND_SIGNING_SECRET/);
  });
});

describe("compose-loan-message", () => {
  it.each([
    ["loan.requested", "Ben wants to borrow your Cordless drill"],
    ["loan.approved", "Your request for the Cordless drill was approved"],
    ["loan.declined", "Your request for the Cordless drill was declined"],
    ["loan.returned", "Thanks for returning the Cordless drill"],
  ])("writes a message for %s", async (event, subject) => {
    const [verified] = await runCodeNode(
      "verify-loan-event",
      [await webhookItem({ ...loanEvent, event })],
      env,
    );
    const [out] = await runCodeNode("compose-loan-message", [verified]);
    expect(out.json).toMatchObject({ delivered: true, to: "ada@example.com", subject });
    expect(out.json.text).toContain("Hi Ada");
  });

  it("throws on an unknown event so the error workflow sees it", async () => {
    await expect(
      runCodeNode("compose-loan-message", [{ json: { ...loanEvent, event: "loan.exploded" } }]),
    ).rejects.toThrow(/Unknown loan event/);
  });
});

describe("sign-request", () => {
  it("produces signatures Convex accepts, one per item", async () => {
    const items = [
      { json: { body: { asOf: "2026-06-13" } } },
      { json: { body: { loanId: "a", status: "sent" } } },
    ];
    const out = await runCodeNode("sign-request", items, env);
    expect(out).toHaveLength(2);
    for (const { json } of out) {
      expect(
        await verifySignature({
          secret: INBOUND,
          body: json.raw as string,
          signature: json.signature as string,
          timestamp: json.timestamp as string,
          nowSeconds: nowSeconds(),
        }),
      ).toEqual({ ok: true });
    }
  });
});

describe("overdue reminder chain", () => {
  async function convexResponse(data: unknown, secret = OUTBOUND) {
    const body = JSON.stringify(data);
    const ts = nowSeconds();
    return {
      // Shape of the HTTP Request node output with "Full response" and text format.
      json: {
        data: body,
        headers: {
          "x-lendloop-signature": await signPayload(secret, body, ts),
          "x-lendloop-timestamp": String(ts),
        },
        statusCode: 200,
      },
    };
  }

  const overdue = {
    asOf: "2026-06-13",
    loans: [
      {
        loanId: "l1",
        borrowerFirstName: "Ben",
        borrowerEmail: "ben@example.com",
        toolName: "Drill",
        endDate: "2026-06-11",
        daysOverdue: 2,
      },
      {
        loanId: "l2",
        borrowerFirstName: "Cy",
        borrowerEmail: "",
        toolName: "Tent",
        endDate: "2026-06-12",
        daysOverdue: 1,
      },
    ],
  };

  it("dates the query with today in UTC", async () => {
    const [out] = await runCodeNode("overdue-request-body", [{ json: {} }]);
    expect(out.json).toEqual({ reminderDate: "2026-06-13", body: { asOf: "2026-06-13" } });
  });

  it("verifies the Convex response, splits loans, and builds idempotent write-backs", async () => {
    const loans = await runCodeNode(
      "verify-overdue-response",
      [await convexResponse(overdue)],
      env,
    );
    expect(loans.map((l) => l.json.loanId)).toEqual(["l1", "l2"]);

    const writeBacks = await runCodeNode("send-reminder", loans);
    expect(writeBacks.map((w) => w.json.body)).toEqual([
      { loanId: "l1", reminderDate: "2026-06-13", status: "sent" },
      {
        loanId: "l2",
        reminderDate: "2026-06-13",
        status: "failed",
        detail: "missing borrower email",
      },
    ]);
  });

  it("refuses to act on a response that was not signed by Convex", async () => {
    await expect(
      runCodeNode("verify-overdue-response", [await convexResponse(overdue, "forged")], env),
    ).rejects.toThrow(/signature mismatch/);
    await expect(
      runCodeNode("verify-overdue-response", [{ json: { data: "{}", headers: {} } }], env),
    ).rejects.toThrow(/not signed/);
  });
});

describe("error-report-body", () => {
  it("sends names and the message only, never run data", async () => {
    const [out] = await runCodeNode("error-report-body", [
      {
        json: {
          execution: {
            id: 77,
            lastNodeExecuted: "Send reminder",
            error: { message: "x".repeat(400) },
          },
          workflow: { name: "LendLoop - Daily overdue reminders", nodes: ["secret stuff"] },
        },
      },
    ]);
    const body = out.json.body as Record<string, string>;
    expect(Object.keys(body).sort()).toEqual(["executionId", "message", "node", "workflow"]);
    expect(body.executionId).toBe("77");
    expect(body.message).toHaveLength(300);
  });
});
