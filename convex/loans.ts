import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import {
  badRequest,
  displayName,
  forbidden,
  notFound,
  requireAdmin,
  requireViewer,
} from "./lib/auth";
import {
  isOverdue,
  rangesOverlap,
  toIsoDate,
  validateLoanRange,
  type DateRangeError,
} from "./lib/dates";
import { canCancelRequest, canRequestTool, canTransitionLoan } from "./lib/permissions";
import type { LoanStatus } from "./lib/validators";

const RANGE_ERRORS: Record<DateRangeError, { message: string; field: "startDate" | "endDate" }> = {
  invalid_format: { message: "Pick a valid date.", field: "startDate" },
  end_before_start: {
    message: "The return date must be on or after the start date.",
    field: "endDate",
  },
  starts_in_past: { message: "The start date cannot be in the past.", field: "startDate" },
  too_long: { message: "Loans can be at most 30 days.", field: "endDate" },
};

async function approvedLoansFor(ctx: QueryCtx, toolId: Id<"tools">) {
  return await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId))
    .filter((q) => q.eq(q.field("status"), "approved"))
    .collect();
}

async function notifyLoanEvent(ctx: MutationCtx, loanId: Id<"loans">, status: LoanStatus) {
  // Runs after this transaction commits, so a failed send never rolls back the user action.
  // The status is captured now: if the owner acts before this send runs, each event still
  // describes what actually happened at the time.
  await ctx.scheduler.runAfter(0, internal.notifications.sendLoanEvent, {
    loanId,
    status,
    attempt: 1,
  });
}

export const request = mutation({
  args: { toolId: v.id("tools"), startDate: v.string(), endDate: v.string() },
  handler: async (ctx, { toolId, startDate, endDate }) => {
    const viewer = await requireViewer(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw notFound("Tool");
    if (!canRequestTool(viewer, tool)) throw forbidden("You cannot borrow your own tool.");

    // Dates are picked in the browser's local time. Accept "yesterday in UTC" as the floor so
    // someone west of UTC is not told their today is in the past late in the evening.
    const earliest = toIsoDate(Date.now() - 24 * 60 * 60 * 1000);
    const rangeError = validateLoanRange(startDate, endDate, earliest);
    if (rangeError)
      throw badRequest(RANGE_ERRORS[rangeError].message, RANGE_ERRORS[rangeError].field);

    const clash = (await approvedLoansFor(ctx, toolId)).some((l) =>
      rangesOverlap(l, { startDate, endDate }),
    );
    if (clash)
      throw badRequest("The tool is already lent out for some of those dates.", "startDate");

    const pending = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", viewer._id))
      .filter((q) => q.and(q.eq(q.field("toolId"), toolId), q.eq(q.field("status"), "requested")))
      .first();
    if (pending) throw badRequest("You already have a pending request for this tool.");

    const loanId = await ctx.db.insert("loans", {
      toolId,
      ownerId: tool.ownerId,
      borrowerId: viewer._id,
      startDate,
      endDate,
      status: "requested",
    });
    await notifyLoanEvent(ctx, loanId, "requested");
    return loanId;
  },
});

/** Owner actions: approve or decline a request, or mark an approved loan as returned. */
export const setStatus = mutation({
  args: {
    loanId: v.id("loans"),
    status: v.union(v.literal("approved"), v.literal("declined"), v.literal("returned")),
  },
  handler: async (ctx, { loanId, status }) => {
    const viewer = await requireViewer(ctx);
    const loan = await ctx.db.get(loanId);
    if (!loan) throw notFound("Request");
    if (!canTransitionLoan(viewer, loan, status)) {
      throw forbidden("Only the tool owner can do that, and only from the current status.");
    }

    if (status === "approved") {
      const others = (await approvedLoansFor(ctx, loan.toolId)).filter((l) => l._id !== loanId);
      if (others.some((l) => rangesOverlap(l, loan))) {
        throw badRequest("Those dates overlap a loan you already approved.");
      }
    }

    await ctx.db.patch(loanId, {
      status,
      ...(status === "returned" ? { returnedAt: Date.now() } : {}),
    });
    await notifyLoanEvent(ctx, loanId, status);

    // Approving one request makes overlapping pending requests impossible. Decline them now.
    if (status === "approved") {
      const competing = await ctx.db
        .query("loans")
        .withIndex("by_tool", (q) => q.eq("toolId", loan.toolId))
        .filter((q) => q.eq(q.field("status"), "requested"))
        .collect();
      for (const other of competing) {
        if (rangesOverlap(other, loan)) {
          await ctx.db.patch(other._id, { status: "declined" });
          await notifyLoanEvent(ctx, other._id, "declined");
        }
      }
    }
  },
});

export const cancel = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const viewer = await requireViewer(ctx);
    const loan = await ctx.db.get(loanId);
    if (!loan) throw notFound("Request");
    if (!canCancelRequest(viewer, loan))
      throw forbidden("Only pending requests you made can be cancelled.");
    await ctx.db.delete(loanId);
  },
});

async function withDetails(ctx: QueryCtx, loans: Doc<"loans">[], today: string) {
  return await Promise.all(
    loans.map(async (loan) => {
      const [tool, owner, borrower, events] = await Promise.all([
        ctx.db.get(loan.toolId),
        ctx.db.get(loan.ownerId),
        ctx.db.get(loan.borrowerId),
        ctx.db
          .query("automationEvents")
          .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
          .order("desc")
          .take(5),
      ]);
      return {
        _id: loan._id,
        status: loan.status,
        startDate: loan.startDate,
        endDate: loan.endDate,
        overdue: isOverdue(loan, today),
        toolId: tool?._id ?? null,
        toolName: tool?.name ?? "Removed listing",
        toolCategory: tool?.category ?? "other",
        toolImageUrl: tool?.imageId ? await ctx.storage.getUrl(tool.imageId) : null,
        ownerName: displayName(owner),
        borrowerName: displayName(borrower),
        activity: events.map((e) => ({
          kind: e.kind,
          status: e.status,
          at: e._creationTime,
        })),
      };
    }),
  );
}

export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await requireViewer(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", viewer._id))
      .order("desc")
      .collect();
    return await withDetails(ctx, loans, toIsoDate(Date.now()));
  },
});

export const incoming = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await requireViewer(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", viewer._id))
      .order("desc")
      .collect();
    return await withDetails(ctx, loans, toIsoDate(Date.now()));
  },
});

export const listAll = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").order("desc").take(200);
    return await withDetails(ctx, loans, toIsoDate(Date.now()));
  },
});
