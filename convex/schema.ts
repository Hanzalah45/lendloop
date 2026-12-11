import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  automationKind,
  automationStatus,
  loanStatus,
  role,
  toolCategory,
  toolCondition,
} from "./lib/validators";

export default defineSchema({
  users: defineTable({
    tokenIdentifier: v.string(),
    name: v.string(),
    email: v.string(),
    role,
    trustedLender: v.boolean(),
  })
    .index("by_token", ["tokenIdentifier"])
    .index("by_email", ["email"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: toolCategory,
    condition: toolCondition,
    description: v.string(),
    // Optional photo in Convex file storage.
    imageId: v.optional(v.id("_storage")),
  })
    .index("by_owner", ["ownerId"])
    .index("by_category", ["category"]),

  loans: defineTable({
    toolId: v.id("tools"),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    // Calendar dates as YYYY-MM-DD. Lending is day based, so we avoid time zones on purpose.
    startDate: v.string(),
    endDate: v.string(),
    status: loanStatus,
    returnedAt: v.optional(v.number()),
  })
    .index("by_tool", ["toolId"])
    .index("by_owner", ["ownerId"])
    .index("by_borrower", ["borrowerId"])
    .index("by_status_and_end", ["status", "endDate"]),

  // One row per automation outcome reported back by n8n (or by our own sender on failure).
  // `idempotencyKey` is unique per logical event so retries never create duplicates.
  automationEvents: defineTable({
    loanId: v.optional(v.id("loans")),
    kind: automationKind,
    status: automationStatus,
    idempotencyKey: v.string(),
    detail: v.optional(v.string()),
  })
    .index("by_key", ["idempotencyKey"])
    .index("by_loan", ["loanId"])
    .index("by_status", ["status"]),
});
