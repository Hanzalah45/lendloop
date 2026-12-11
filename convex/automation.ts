import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, internalQuery, query } from "./_generated/server";
import { displayName, requireAdmin } from "./lib/auth";
import { daysBetween, isIsoDate } from "./lib/dates";
import { automationKind, automationStatus, loanStatus } from "./lib/validators";

const RECIPIENT_BY_STATUS = {
  requested: "owner",
  approved: "borrower",
  declined: "borrower",
  returned: "borrower",
} as const;

/**
 * Builds the smallest payload n8n needs to notify one person about one loan event.
 * Data minimization: first name, email of the recipient only, tool name, dates, status.
 * No ids of other users, no description, no full names.
 */
export const loanEventPayload = internalQuery({
  args: { loanId: v.id("loans"), status: loanStatus },
  handler: async (ctx, { loanId, status }) => {
    const loan = await ctx.db.get(loanId);
    if (!loan) return null;
    const [tool, owner, borrower] = await Promise.all([
      ctx.db.get(loan.toolId),
      ctx.db.get(loan.ownerId),
      ctx.db.get(loan.borrowerId),
    ]);
    const recipientRole = RECIPIENT_BY_STATUS[status];
    const recipient = recipientRole === "owner" ? owner : borrower;
    const otherParty = recipientRole === "owner" ? borrower : owner;
    if (!recipient) return null;

    return {
      event: `loan.${status}` as const,
      idempotencyKey: `loan-event:${loan._id}:${status}`,
      loanId: loan._id,
      recipient: { firstName: displayName(recipient), email: recipient.email, role: recipientRole },
      otherPartyFirstName: displayName(otherParty),
      toolName: tool?.name ?? "a tool",
      startDate: loan.startDate,
      endDate: loan.endDate,
      status,
    };
  },
});

/** Approved, not returned, and past the end date, as of `today` (YYYY-MM-DD). */
export const overdueLoans = internalQuery({
  args: { today: v.string() },
  handler: async (ctx, { today }) => {
    if (!isIsoDate(today)) throw new Error("today must be YYYY-MM-DD");
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_status_and_end", (q) => q.eq("status", "approved").lt("endDate", today))
      .collect();

    return await Promise.all(
      loans.map(async (loan) => {
        const [tool, borrower] = await Promise.all([
          ctx.db.get(loan.toolId),
          ctx.db.get(loan.borrowerId),
        ]);
        return {
          loanId: loan._id,
          borrowerFirstName: displayName(borrower),
          borrowerEmail: borrower?.email ?? "",
          toolName: tool?.name ?? "a tool",
          endDate: loan.endDate,
          daysOverdue: daysBetween(loan.endDate, today),
        };
      }),
    );
  },
});

/**
 * Idempotent write. The same idempotency key always maps to one row.
 * A later "sent" upgrades an earlier "failed" (a retry that worked); nothing else changes it.
 */
export const recordEvent = internalMutation({
  args: {
    loanId: v.optional(v.id("loans")),
    kind: automationKind,
    status: automationStatus,
    idempotencyKey: v.string(),
    detail: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", args.idempotencyKey))
      .unique();

    if (existing) {
      if (existing.status === "failed" && args.status === "sent") {
        await ctx.db.patch(existing._id, { status: "sent", detail: undefined });
        return { id: existing._id, duplicate: false };
      }
      return { id: existing._id, duplicate: true };
    }

    const id = await ctx.db.insert("automationEvents", {
      loanId: args.loanId,
      kind: args.kind,
      status: args.status,
      idempotencyKey: args.idempotencyKey,
      detail: args.detail?.slice(0, 500),
    });
    return { id, duplicate: false };
  },
});

/**
 * Write-back from the overdue workflow. Validates the loan id from the untrusted body
 * and keys the record by loan + reminder date, so re-running the workflow the same day
 * (or n8n retrying the HTTP call) never creates a second reminder record.
 */
export const recordReminder = internalMutation({
  args: {
    loanId: v.string(),
    reminderDate: v.string(),
    status: automationStatus,
    detail: v.optional(v.string()),
  },
  handler: async (ctx, { loanId, reminderDate, status, detail }) => {
    const id = ctx.db.normalizeId("loans", loanId);
    if (!id || !isIsoDate(reminderDate)) return { ok: false as const, error: "invalid_input" };
    const loan: Doc<"loans"> | null = await ctx.db.get(id);
    if (!loan) return { ok: false as const, error: "unknown_loan" };

    const idempotencyKey = `overdue:${id}:${reminderDate}`;
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", idempotencyKey))
      .unique();
    if (existing && !(existing.status === "failed" && status === "sent")) {
      return { ok: true as const, duplicate: true };
    }
    if (existing) {
      await ctx.db.patch(existing._id, { status, detail: undefined });
    } else {
      await ctx.db.insert("automationEvents", {
        loanId: id,
        kind: "overdue_reminder",
        status,
        idempotencyKey,
        detail: detail?.slice(0, 500),
      });
    }
    return { ok: true as const, duplicate: false };
  },
});

export const recentFailures = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const failures = await ctx.db
      .query("automationEvents")
      .withIndex("by_status", (q) => q.eq("status", "failed"))
      .order("desc")
      .take(50);
    return failures.map((f) => ({
      _id: f._id,
      kind: f.kind,
      detail: f.detail ?? "",
      loanId: f.loanId ?? null,
      at: f._creationTime,
    }));
  },
});
