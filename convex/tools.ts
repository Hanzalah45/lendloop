import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { badRequest, displayName, forbidden, notFound, requireViewer } from "./lib/auth";
import { toIsoDate } from "./lib/dates";
import { canDeleteTool, canEditTool } from "./lib/permissions";
import { toolCategory, toolCondition } from "./lib/validators";

const LIMITS = { name: 80, description: 500 };

function cleanToolInput(input: { name: string; description: string }) {
  const name = input.name.trim();
  const description = input.description.trim();
  if (!name) throw badRequest("Tool name is required.");
  if (name.length > LIMITS.name)
    throw badRequest(`Name must be ${LIMITS.name} characters or less.`);
  if (description.length > LIMITS.description) {
    throw badRequest(`Description must be ${LIMITS.description} characters or less.`);
  }
  return { name, description };
}

export type Availability = { state: "available" } | { state: "on_loan"; until: string };

/** A tool is out while an approved loan covers today (or is overdue). */
async function availabilityOf(
  ctx: QueryCtx,
  toolId: Id<"tools">,
  today: string,
): Promise<Availability> {
  const active = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId))
    .filter((q) => q.eq(q.field("status"), "approved"))
    .collect();
  const current = active.find((l) => l.startDate <= today);
  return current ? { state: "on_loan", until: current.endDate } : { state: "available" };
}

/**
 * Public, unauthenticated list for the landing page.
 * Returns name and category only. No owner, condition or description.
 */
export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db.query("tools").order("desc").take(100);
    return tools.map((t) => ({ _id: t._id, name: t.name, category: t.category }));
  },
});

export const list = query({
  args: { category: v.optional(toolCategory) },
  handler: async (ctx, { category }) => {
    const viewer = await requireViewer(ctx);
    const today = toIsoDate(Date.now());

    const tools: Doc<"tools">[] = category
      ? await ctx.db
          .query("tools")
          .withIndex("by_category", (q) => q.eq("category", category))
          .order("desc")
          .collect()
      : await ctx.db.query("tools").order("desc").collect();

    return await Promise.all(
      tools.map(async (tool) => {
        const owner = await ctx.db.get(tool.ownerId);
        return {
          _id: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          ownerName: displayName(owner),
          ownerTrusted: owner?.trustedLender ?? false,
          isMine: tool.ownerId === viewer._id,
          availability: await availabilityOf(ctx, tool._id, today),
        };
      }),
    );
  },
});

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await requireViewer(ctx);
    const today = toIsoDate(Date.now());
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", viewer._id))
      .order("desc")
      .collect();
    return await Promise.all(
      tools.map(async (tool) => ({
        ...tool,
        availability: await availabilityOf(ctx, tool._id, today),
      })),
    );
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    category: toolCategory,
    condition: toolCondition,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const viewer = await requireViewer(ctx);
    const { name, description } = cleanToolInput(args);
    return await ctx.db.insert("tools", {
      ownerId: viewer._id,
      name,
      description,
      category: args.category,
      condition: args.condition,
    });
  },
});

export const update = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.string(),
    category: toolCategory,
    condition: toolCondition,
    description: v.string(),
  },
  handler: async (ctx, { toolId, ...args }) => {
    const viewer = await requireViewer(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw notFound("Tool");
    if (!canEditTool(viewer, tool)) throw forbidden("You can only edit your own listings.");
    const { name, description } = cleanToolInput(args);
    await ctx.db.patch(toolId, {
      name,
      description,
      category: args.category,
      condition: args.condition,
    });
  },
});

/**
 * Owners delete their own listing; admins can remove any listing.
 * Open requests on the tool are declined so borrowers are not left waiting.
 */
export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const viewer = await requireViewer(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw notFound("Tool");
    if (!canDeleteTool(viewer, tool)) throw forbidden("You can only remove your own listings.");

    const loans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", toolId))
      .collect();

    const onLoan = loans.some((l) => l.status === "approved");
    if (onLoan && viewer.role !== "admin") {
      throw badRequest("This tool is out on loan. Mark it returned before removing it.");
    }

    for (const loan of loans) {
      if (loan.status === "requested") await ctx.db.patch(loan._id, { status: "declined" });
    }
    await ctx.db.delete(toolId);
  },
});
