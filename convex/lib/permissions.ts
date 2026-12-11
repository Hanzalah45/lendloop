import type { LoanStatus, Role } from "./validators";

/**
 * Pure access rules. Every Convex function goes through these, so the UI can hide
 * buttons but the backend is the real gate.
 */

export type Actor = { _id: string; role: Role };
type Owned = { ownerId: string };
type LoanParties = { ownerId: string; borrowerId: string };

export const isAdmin = (actor: Actor) => actor.role === "admin";

export function canEditTool(actor: Actor, tool: Owned): boolean {
  return tool.ownerId === actor._id;
}

/** Owners can delete their own listing. Admins can remove any listing (moderation). */
export function canDeleteTool(actor: Actor, tool: Owned): boolean {
  return tool.ownerId === actor._id || isAdmin(actor);
}

export function canRequestTool(actor: Actor, tool: Owned): boolean {
  return tool.ownerId !== actor._id;
}

export function canViewLoan(actor: Actor, loan: LoanParties): boolean {
  return loan.ownerId === actor._id || loan.borrowerId === actor._id || isAdmin(actor);
}

/**
 * Status changes allowed per party. Admins get no shortcut here on purpose:
 * they moderate listings, they do not approve loans on someone else's behalf.
 */
const OWNER_TRANSITIONS: Partial<Record<LoanStatus, LoanStatus[]>> = {
  requested: ["approved", "declined"],
  approved: ["returned"],
};

export function canTransitionLoan(
  actor: Actor,
  loan: LoanParties & { status: LoanStatus },
  next: LoanStatus,
): boolean {
  if (loan.ownerId !== actor._id) return false;
  return OWNER_TRANSITIONS[loan.status]?.includes(next) ?? false;
}

export function canCancelRequest(
  actor: Actor,
  loan: LoanParties & { status: LoanStatus },
): boolean {
  return loan.borrowerId === actor._id && loan.status === "requested";
}
