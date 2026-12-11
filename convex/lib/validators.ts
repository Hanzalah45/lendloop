import { v, type Infer } from "convex/values";

export const TOOL_CATEGORIES = [
  "power_tools",
  "hand_tools",
  "garden",
  "kitchen",
  "camping",
  "cleaning",
  "other",
] as const;

export const TOOL_CONDITIONS = ["new", "good", "fair", "worn"] as const;

export const role = v.union(v.literal("admin"), v.literal("user"));

export const toolCategory = v.union(...TOOL_CATEGORIES.map((c) => v.literal(c)));

export const toolCondition = v.union(...TOOL_CONDITIONS.map((c) => v.literal(c)));

export const loanStatus = v.union(
  v.literal("requested"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("returned"),
);

export const automationKind = v.union(
  v.literal("request_notification"),
  v.literal("overdue_reminder"),
  v.literal("workflow_error"),
);

export const automationStatus = v.union(v.literal("sent"), v.literal("failed"));

export type Role = Infer<typeof role>;
export type ToolCategory = Infer<typeof toolCategory>;
export type ToolCondition = Infer<typeof toolCondition>;
export type LoanStatus = Infer<typeof loanStatus>;
export type AutomationKind = Infer<typeof automationKind>;
