import { ConvexError } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type Ctx = QueryCtx | MutationCtx;

export async function getViewer(ctx: Ctx): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
}

export async function requireViewer(ctx: Ctx): Promise<Doc<"users">> {
  const viewer = await getViewer(ctx);
  if (!viewer) {
    throw new ConvexError({ code: "UNAUTHENTICATED", message: "Please sign in first." });
  }
  return viewer;
}

export async function requireAdmin(ctx: Ctx): Promise<Doc<"users">> {
  const viewer = await requireViewer(ctx);
  if (viewer.role !== "admin") {
    throw new ConvexError({ code: "FORBIDDEN", message: "Admins only." });
  }
  return viewer;
}

export function forbidden(
  message = "You cannot do that.",
): ConvexError<{ code: string; message: string }> {
  return new ConvexError({ code: "FORBIDDEN", message });
}

export function notFound(what: string): ConvexError<{ code: string; message: string }> {
  return new ConvexError({ code: "NOT_FOUND", message: `${what} not found.` });
}

/**
 * A user-fixable error. `field` names the form input it belongs to, so the UI can show
 * the message under that input instead of at the top of the form.
 */
export function badRequest(
  message: string,
  field?: string,
): ConvexError<{ code: string; message: string; field?: string }> {
  return new ConvexError(
    field ? { code: "BAD_REQUEST", message, field } : { code: "BAD_REQUEST", message },
  );
}

/** First name only. Other users never see full names or emails. */
export function displayName(user: Pick<Doc<"users">, "name"> | null): string {
  if (!user) return "Unknown";
  return user.name.trim().split(/\s+/)[0] || "Neighbor";
}
