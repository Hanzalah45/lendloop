import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { badRequest, displayName, forbidden, notFound, requireViewer } from "./lib/auth";
import { toIsoDate } from "./lib/dates";
import { canDeleteTool, canEditTool } from "./lib/permissions";
import { toolCategory, toolCondition } from "./lib/validators";

const LIMITS = { name: 80, description: 500 };
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function cleanToolInput(input: { name: string; description: string }) {
  const name = input.name.trim();
  const description = input.description.trim();
  if (!name) throw badRequest("Give the tool a name.", "name");
  if (name.length > LIMITS.name) {
    throw badRequest(`Keep the name under ${LIMITS.name} characters.`, "name");
  }
  if (description.length > LIMITS.description) {
    throw badRequest(`Keep the description under ${LIMITS.description} characters.`, "description");
  }
  return { name, description };
}

/** Uploaded files are checked on the server: type and size come from storage, not the client. */
async function checkImage(ctx: MutationCtx, imageId: Id<"_storage">) {
  const file = await ctx.db.system.get(imageId);
  if (!file) throw badRequest("The photo upload did not finish. Try again.", "image");
  if (!file.contentType || !IMAGE_TYPES.includes(file.contentType)) {
    await ctx.storage.delete(imageId);
    throw badRequest("Use a JPG, PNG or WebP photo.", "image");
  }
  if (file.size > MAX_IMAGE_BYTES) {
    await ctx.storage.delete(imageId);
    throw badRequest("Keep the photo under 5 MB.", "image");
  }
}

export type Availability = { state: "available" } | { state: "on_loan"; until: string };

async function approvedLoans(ctx: QueryCtx, toolId: Id<"tools">) {
  return await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId))
    .filter((q) => q.eq(q.field("status"), "approved"))
    .collect();
}

/** A tool is out while an approved loan covers today (or is overdue). */
async function availabilityOf(
  ctx: QueryCtx,
  toolId: Id<"tools">,
  today: string,
): Promise<Availability> {
  const current = (await approvedLoans(ctx, toolId)).find((l) => l.startDate <= today);
  return current ? { state: "on_loan", until: current.endDate } : { state: "available" };
}

async function imageUrl(ctx: QueryCtx, tool: Doc<"tools">) {
  return tool.imageId ? await ctx.storage.getUrl(tool.imageId) : null;
}

/**
 * Public, unauthenticated list for the landing page.
 * Returns name and category only. No owner, condition, description or photo.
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
          imageUrl: await imageUrl(ctx, tool),
          ownerName: displayName(owner),
          ownerTrusted: owner?.trustedLender ?? false,
          isMine: tool.ownerId === viewer._id,
          availability: await availabilityOf(ctx, tool._id, today),
        };
      }),
    );
  },
});

/** One tool with the dates it is already booked, for the tool page. */
export const get = query({
  args: { toolId: v.string() },
  handler: async (ctx, args) => {
    const viewer = await requireViewer(ctx);
    const toolId = ctx.db.normalizeId("tools", args.toolId);
    const tool = toolId ? await ctx.db.get(toolId) : null;
    if (!tool) return null;
    const today = toIsoDate(Date.now());
    const owner = await ctx.db.get(tool.ownerId);
    const booked = (await approvedLoans(ctx, tool._id))
      .filter((l) => l.endDate >= today)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .map((l) => ({ startDate: l.startDate, endDate: l.endDate }));
    const myPending = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", viewer._id))
      .filter((q) => q.and(q.eq(q.field("toolId"), tool._id), q.eq(q.field("status"), "requested")))
      .first();

    return {
      _id: tool._id,
      name: tool.name,
      category: tool.category,
      condition: tool.condition,
      description: tool.description,
      imageUrl: await imageUrl(ctx, tool),
      ownerName: displayName(owner),
      ownerTrusted: owner?.trustedLender ?? false,
      isMine: tool.ownerId === viewer._id,
      availability: await availabilityOf(ctx, tool._id, today),
      booked,
      myPendingRequest: myPending
        ? { startDate: myPending.startDate, endDate: myPending.endDate }
        : null,
    };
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
        imageUrl: await imageUrl(ctx, tool),
        availability: await availabilityOf(ctx, tool._id, today),
      })),
    );
  },
});

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireViewer(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

const toolFields = {
  name: v.string(),
  category: toolCategory,
  condition: toolCondition,
  description: v.string(),
  imageId: v.optional(v.id("_storage")),
};

export const create = mutation({
  args: toolFields,
  handler: async (ctx, args) => {
    const viewer = await requireViewer(ctx);
    const { name, description } = cleanToolInput(args);
    if (args.imageId) await checkImage(ctx, args.imageId);
    return await ctx.db.insert("tools", {
      ownerId: viewer._id,
      name,
      description,
      category: args.category,
      condition: args.condition,
      imageId: args.imageId,
    });
  },
});

export const update = mutation({
  args: {
    toolId: v.id("tools"),
    ...toolFields,
    /** Set to true to delete the current photo without uploading a new one. */
    removeImage: v.optional(v.boolean()),
  },
  handler: async (ctx, { toolId, removeImage, ...args }) => {
    const viewer = await requireViewer(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw notFound("Tool");
    if (!canEditTool(viewer, tool)) throw forbidden("You can only edit your own listings.");
    const { name, description } = cleanToolInput(args);

    let imageId = tool.imageId;
    if (args.imageId && args.imageId !== tool.imageId) {
      await checkImage(ctx, args.imageId);
      imageId = args.imageId;
    } else if (removeImage) {
      imageId = undefined;
    }
    if (tool.imageId && tool.imageId !== imageId) await ctx.storage.delete(tool.imageId);

    await ctx.db.patch(toolId, {
      name,
      description,
      category: args.category,
      condition: args.condition,
      imageId,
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
    if (tool.imageId) await ctx.storage.delete(tool.imageId);
    await ctx.db.delete(toolId);
  },
});
