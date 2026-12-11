import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import { day, seed, setupBackend } from "./helpers";

afterEach(() => {
  vi.useRealTimers();
});

describe("requesting a tool", () => {
  it("creates a pending request visible to both parties only", async () => {
    const t = setupBackend();
    const { ada, ben, cy, drillId } = await seed(t);
    await ben.as.mutation(api.loans.request, {
      toolId: drillId,
      startDate: day(1),
      endDate: day(3),
    });

    const mine = await ben.as.query(api.loans.myRequests, {});
    expect(mine).toMatchObject([
      { status: "requested", toolName: "Cordless drill", ownerName: "Ada", startDate: day(1) },
    ]);
    expect(await ada.as.query(api.loans.incoming, {})).toHaveLength(1);
    expect(await cy.as.query(api.loans.incoming, {})).toHaveLength(0);
    expect(await cy.as.query(api.loans.myRequests, {})).toHaveLength(0);
  });

  it("rejects borrowing your own tool", async () => {
    const t = setupBackend();
    const { ada, drillId } = await seed(t);
    await expect(
      ada.as.mutation(api.loans.request, { toolId: drillId, startDate: day(1), endDate: day(1) }),
    ).rejects.toThrow(/own tool/);
  });

  it.each([
    [day(-3), day(1), /past/],
    [day(3), day(1), /on or after the start/],
    [day(1), day(40), /30 days/],
    ["2026-02-30", day(1), /valid date/],
  ])("rejects range %s to %s", async (startDate, endDate, message) => {
    const t = setupBackend();
    const { ben, drillId } = await seed(t);
    await expect(
      ben.as.mutation(api.loans.request, { toolId: drillId, startDate, endDate }),
    ).rejects.toThrow(message);
  });

  it("allows yesterday (UTC) so users west of UTC can pick their local today", async () => {
    const t = setupBackend();
    const { ben, drillId } = await seed(t);
    await expect(
      ben.as.mutation(api.loans.request, { toolId: drillId, startDate: day(-1), endDate: day(0) }),
    ).resolves.toBeTruthy();
  });

  it("rejects a duplicate pending request and dates that clash with an approved loan", async () => {
    const t = setupBackend();
    const { ada, ben, cy, drillId } = await seed(t);
    const loanId = await ben.as.mutation(api.loans.request, {
      toolId: drillId,
      startDate: day(1),
      endDate: day(3),
    });
    await expect(
      ben.as.mutation(api.loans.request, { toolId: drillId, startDate: day(5), endDate: day(6) }),
    ).rejects.toThrow(/already have a pending/);

    await ada.as.mutation(api.loans.setStatus, { loanId, status: "approved" });
    await expect(
      cy.as.mutation(api.loans.request, { toolId: drillId, startDate: day(3), endDate: day(4) }),
    ).rejects.toThrow(/already lent out/);
    await expect(
      cy.as.mutation(api.loans.request, { toolId: drillId, startDate: day(4), endDate: day(5) }),
    ).resolves.toBeTruthy();
  });
});

describe("owner decisions", () => {
  it("runs the full approve then return flow", async () => {
    const t = setupBackend();
    const { ada, ben, drillId } = await seed(t);
    const loanId = await ben.as.mutation(api.loans.request, {
      toolId: drillId,
      startDate: day(0),
      endDate: day(2),
    });

    await ada.as.mutation(api.loans.setStatus, { loanId, status: "approved" });
    expect((await ben.as.query(api.loans.myRequests, {}))[0].status).toBe("approved");

    await ada.as.mutation(api.loans.setStatus, { loanId, status: "returned" });
    const [loan] = await ben.as.query(api.loans.myRequests, {});
    expect(loan.status).toBe("returned");
    expect((await ben.as.query(api.tools.list, {}))[0].availability.state).toBe("available");
  });

  it("does not let the borrower, a stranger or an admin decide for the owner", async () => {
    const t = setupBackend();
    const { ben, cy, admin, drillId } = await seed(t);
    const loanId = await ben.as.mutation(api.loans.request, {
      toolId: drillId,
      startDate: day(1),
      endDate: day(2),
    });
    for (const actor of [ben, cy, admin]) {
      await expect(
        actor.as.mutation(api.loans.setStatus, { loanId, status: "approved" }),
      ).rejects.toThrow(/Only the tool owner/);
    }
  });

  it("rejects skipping states, like returning a request that was never approved", async () => {
    const t = setupBackend();
    const { ada, ben, drillId } = await seed(t);
    const loanId = await ben.as.mutation(api.loans.request, {
      toolId: drillId,
      startDate: day(1),
      endDate: day(2),
    });
    await expect(
      ada.as.mutation(api.loans.setStatus, { loanId, status: "returned" }),
    ).rejects.toThrow(/current status/);
    await ada.as.mutation(api.loans.setStatus, { loanId, status: "declined" });
    await expect(
      ada.as.mutation(api.loans.setStatus, { loanId, status: "approved" }),
    ).rejects.toThrow(/current status/);
  });

  it("declines overlapping pending requests when one is approved", async () => {
    const t = setupBackend();
    const { ada, ben, cy, drillId } = await seed(t);
    const first = await ben.as.mutation(api.loans.request, {
      toolId: drillId,
      startDate: day(1),
      endDate: day(3),
    });
    await cy.as.mutation(api.loans.request, {
      toolId: drillId,
      startDate: day(2),
      endDate: day(4),
    });
    const later = await cy.as.query(api.loans.myRequests, {});

    await ada.as.mutation(api.loans.setStatus, { loanId: first, status: "approved" });
    const cyLoans = await cy.as.query(api.loans.myRequests, {});
    expect(cyLoans.find((l) => l._id === later[0]._id)?.status).toBe("declined");
  });
});

describe("cancelling", () => {
  it("lets the borrower withdraw a pending request only", async () => {
    const t = setupBackend();
    const { ada, ben, drillId } = await seed(t);
    const loanId = await ben.as.mutation(api.loans.request, {
      toolId: drillId,
      startDate: day(1),
      endDate: day(2),
    });
    await expect(ada.as.mutation(api.loans.cancel, { loanId })).rejects.toThrow(/you made/);
    await ben.as.mutation(api.loans.cancel, { loanId });
    expect(await ben.as.query(api.loans.myRequests, {})).toHaveLength(0);
  });
});

describe("admin views", () => {
  it("only admins can list every loan and user, or mark trusted lenders", async () => {
    const t = setupBackend();
    const { ada, ben, admin, drillId } = await seed(t);
    await ben.as.mutation(api.loans.request, {
      toolId: drillId,
      startDate: day(1),
      endDate: day(2),
    });

    await expect(ben.as.query(api.loans.listAll, {})).rejects.toThrow(/Admins only/);
    await expect(ben.as.query(api.users.listForAdmin, {})).rejects.toThrow(/Admins only/);
    await expect(
      ben.as.mutation(api.users.setTrustedLender, { userId: ada.id, trusted: true }),
    ).rejects.toThrow(/Admins only/);

    expect(await admin.as.query(api.loans.listAll, {})).toHaveLength(1);
    await admin.as.mutation(api.users.setTrustedLender, { userId: ada.id, trusted: true });
    expect((await ben.as.query(api.tools.list, {}))[0].ownerTrusted).toBe(true);
  });

  it("gets the admin role from ADMIN_EMAILS only", async () => {
    const t = setupBackend();
    const { ben, admin } = await seed(t);
    expect((await admin.as.query(api.users.me, {}))?.role).toBe("admin");
    expect((await ben.as.query(api.users.me, {}))?.role).toBe("user");
  });
});
