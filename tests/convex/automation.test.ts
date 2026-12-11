import { afterEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { signPayload, verifySignature } from "../../convex/lib/signing";
import { ENV, day, seed, setupBackend, type Backend } from "./helpers";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const now = () => Math.floor(Date.now() / 1000);

async function signedPost(
  t: Backend,
  path: string,
  data: unknown,
  secret = ENV.INBOUND_SIGNING_SECRET,
) {
  const body = JSON.stringify(data);
  const ts = now();
  return await t.fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-LendLoop-Signature": await signPayload(secret, body, ts),
      "X-LendLoop-Timestamp": String(ts),
    },
    body,
  });
}

/** Creates an approved loan for Ben that ended two days ago. */
async function overdueLoan(t: Backend) {
  const people = await seed(t);
  const { ada, ben, drillId } = people;
  const loanId = await ben.as.mutation(api.loans.request, {
    toolId: drillId,
    startDate: day(0),
    endDate: day(1),
  });
  await ada.as.mutation(api.loans.setStatus, { loanId, status: "approved" });
  vi.setSystemTime(new Date(`${day(3)}T12:00:00Z`));
  return { ...people, loanId };
}

describe("overdue loans endpoint", () => {
  it("rejects unsigned, wrongly signed and replayed requests", async () => {
    const t = setupBackend({ ...ENV, N8N_LOAN_EVENTS_URL: undefined });
    await overdueLoan(t);

    const unsigned = await t.fetch("/automation/overdue-loans", { method: "POST", body: "{}" });
    expect(unsigned.status).toBe(401);
    expect(await unsigned.json()).toEqual({ error: "missing_headers" });

    const wrongSecret = await signedPost(t, "/automation/overdue-loans", {}, "not-the-secret");
    expect(wrongSecret.status).toBe(401);

    const body = "{}";
    const old = now() - 600;
    const replay = await t.fetch("/automation/overdue-loans", {
      method: "POST",
      headers: {
        "X-LendLoop-Signature": await signPayload(ENV.INBOUND_SIGNING_SECRET, body, old),
        "X-LendLoop-Timestamp": String(old),
      },
      body,
    });
    expect(await replay.json()).toEqual({ error: "stale_timestamp" });
  });

  it("returns only overdue approved loans with minimal fields, and signs the response", async () => {
    const t = setupBackend({ ...ENV, N8N_LOAN_EVENTS_URL: undefined });
    const { loanId } = await overdueLoan(t);

    const res = await signedPost(t, "/automation/overdue-loans", {});
    expect(res.status).toBe(200);
    const raw = await res.text();
    const check = await verifySignature({
      secret: ENV.OUTBOUND_SIGNING_SECRET,
      body: raw,
      signature: res.headers.get("X-LendLoop-Signature"),
      timestamp: res.headers.get("X-LendLoop-Timestamp"),
      nowSeconds: now(),
    });
    expect(check).toEqual({ ok: true });

    expect(JSON.parse(raw)).toEqual({
      asOf: day(3),
      loans: [
        {
          loanId,
          borrowerFirstName: "Ben",
          borrowerEmail: "ben@lendloop.test",
          toolName: "Cordless drill",
          endDate: day(1),
          daysOverdue: 2,
        },
      ],
    });
  });

  it("stops listing a loan once it is returned", async () => {
    const t = setupBackend({ ...ENV, N8N_LOAN_EVENTS_URL: undefined });
    const { ada, loanId } = await overdueLoan(t);
    await ada.as.mutation(api.loans.setStatus, { loanId, status: "returned" });
    const res = await signedPost(t, "/automation/overdue-loans", {});
    expect((await res.json()).loans).toEqual([]);
  });

  it("returns 503 when the integration is not configured", async () => {
    const t = setupBackend();
    const res = await t.fetch("/automation/overdue-loans", { method: "POST", body: "{}" });
    expect(res.status).toBe(503);
  });
});

describe("reminder write-back", () => {
  it("is idempotent per loan and day, and shows up as loan activity", async () => {
    const t = setupBackend({ ...ENV, N8N_LOAN_EVENTS_URL: undefined });
    const { ben, loanId } = await overdueLoan(t);
    const payload = { loanId, reminderDate: day(3), status: "sent" };

    const first = await signedPost(t, "/automation/reminders", payload);
    expect(await first.json()).toEqual({ ok: true, duplicate: false });
    const retry = await signedPost(t, "/automation/reminders", payload);
    expect(await retry.json()).toEqual({ ok: true, duplicate: true });

    const [loan] = await ben.as.query(api.loans.myRequests, {});
    const reminders = loan.activity.filter((a) => a.kind === "overdue_reminder");
    expect(reminders).toHaveLength(1);
    expect(reminders[0].status).toBe("sent");
    expect(loan.overdue).toBe(true);
  });

  it("upgrades a failed reminder when a retry succeeds", async () => {
    const t = setupBackend({ ...ENV, N8N_LOAN_EVENTS_URL: undefined });
    const { admin, loanId } = await overdueLoan(t);
    await signedPost(t, "/automation/reminders", {
      loanId,
      reminderDate: day(3),
      status: "failed",
      detail: "smtp down",
    });
    expect(await admin.as.query(api.automation.recentFailures, {})).toHaveLength(1);

    await signedPost(t, "/automation/reminders", { loanId, reminderDate: day(3), status: "sent" });
    expect(await admin.as.query(api.automation.recentFailures, {})).toHaveLength(0);
  });

  it("rejects bad input without writing anything", async () => {
    const t = setupBackend({ ...ENV, N8N_LOAN_EVENTS_URL: undefined });
    await overdueLoan(t);
    const badStatus = await signedPost(t, "/automation/reminders", {
      loanId: "x",
      reminderDate: day(3),
      status: "maybe",
    });
    expect(badStatus.status).toBe(400);
    const unknownLoan = await signedPost(t, "/automation/reminders", {
      loanId: "not-an-id",
      reminderDate: day(3),
      status: "sent",
    });
    expect(unknownLoan.status).toBe(422);
    const notJson = await t.fetch("/automation/reminders", {
      method: "POST",
      headers: {
        "X-LendLoop-Signature": await signPayload(ENV.INBOUND_SIGNING_SECRET, "nope", now()),
        "X-LendLoop-Timestamp": String(now()),
      },
      body: "nope",
    });
    expect(notJson.status).toBe(400);
  });
});

describe("workflow error reports", () => {
  it("records each n8n execution failure once and shows it to admins only", async () => {
    const t = setupBackend({ ...ENV, N8N_LOAN_EVENTS_URL: undefined });
    const { ben, admin } = await seed(t);
    const report = {
      executionId: "481",
      workflow: "LendLoop - Daily overdue reminders",
      node: "Send reminder",
      message: "boom",
    };

    expect(await (await signedPost(t, "/automation/errors", report)).json()).toEqual({
      ok: true,
      duplicate: false,
    });
    expect(await (await signedPost(t, "/automation/errors", report)).json()).toEqual({
      ok: true,
      duplicate: true,
    });

    const failures = await admin.as.query(api.automation.recentFailures, {});
    expect(failures).toMatchObject([
      {
        kind: "workflow_error",
        detail: "LendLoop - Daily overdue reminders | Send reminder | boom",
      },
    ]);
    await expect(ben.as.query(api.automation.recentFailures, {})).rejects.toThrow(/Admins only/);
  });
});

describe("loan event notifications", () => {
  async function requestDrill(t: Backend) {
    const people = await seed(t);
    const loanId = await people.ben.as.mutation(api.loans.request, {
      toolId: people.drillId,
      startDate: day(1),
      endDate: day(2),
    });
    return { ...people, loanId };
  }

  it("posts a signed, minimal payload to n8n and records the delivery", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const t = setupBackend(ENV);
    const { ada, loanId } = await requestDrill(t);
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(ENV.N8N_LOAN_EVENTS_URL);
    const headers = init.headers as Record<string, string>;
    const body = init.body as string;

    expect(
      await verifySignature({
        secret: ENV.OUTBOUND_SIGNING_SECRET,
        body,
        signature: headers["X-LendLoop-Signature"],
        timestamp: headers["X-LendLoop-Timestamp"],
        nowSeconds: now(),
      }),
    ).toEqual({ ok: true });

    expect(JSON.parse(body)).toEqual({
      event: "loan.requested",
      idempotencyKey: `loan-event:${loanId}:requested`,
      loanId,
      recipient: { firstName: "Ada", email: "ada@lendloop.test", role: "owner" },
      otherPartyFirstName: "Ben",
      toolName: "Cordless drill",
      startDate: day(1),
      endDate: day(2),
      status: "requested",
    });
    expect(headers["Idempotency-Key"]).toBe(`loan-event:${loanId}:requested`);

    const [incoming] = await ada.as.query(api.loans.incoming, {});
    expect(incoming.activity).toMatchObject([{ kind: "request_notification", status: "sent" }]);
  });

  it("notifies the borrower when the owner decides", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const t = setupBackend(ENV);
    const { ada, loanId } = await requestDrill(t);
    await ada.as.mutation(api.loans.setStatus, { loanId, status: "declined" });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const events = fetchMock.mock.calls.map((c) =>
      JSON.parse((c as unknown as [string, RequestInit])[1].body as string),
    );
    expect(events.map((e) => [e.event, e.recipient.firstName])).toEqual([
      ["loan.requested", "Ada"],
      ["loan.declined", "Ben"],
    ]);
  });

  it("retries with backoff, then records a visible failure", async () => {
    const fetchMock = vi.fn(async () => new Response("down", { status: 502 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const t = setupBackend(ENV);
    const { admin } = await requestDrill(t);
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(await admin.as.query(api.automation.recentFailures, {})).toMatchObject([
      { kind: "request_notification", detail: "n8n responded 502" },
    ]);
  });

  it("recovers if a later attempt succeeds", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("ECONNRESET"))
      .mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const t = setupBackend(ENV);
    const { admin } = await requestDrill(t);
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await admin.as.query(api.automation.recentFailures, {})).toHaveLength(0);
  });

  it("does nothing when the loan was cancelled before sending", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const t = setupBackend(ENV);
    const { ben, loanId } = await requestDrill(t);
    await ben.as.mutation(api.loans.cancel, { loanId: loanId as Id<"loans"> });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("recordEvent", () => {
  it("keeps one row per idempotency key", async () => {
    const t = setupBackend();
    const args = {
      kind: "workflow_error" as const,
      status: "failed" as const,
      idempotencyKey: "k1",
    };
    const a = await t.mutation(internal.automation.recordEvent, args);
    const b = await t.mutation(internal.automation.recordEvent, args);
    expect(b).toEqual({ id: a.id, duplicate: true });
  });
});
