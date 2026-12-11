import { describe, expect, it } from "vitest";
import {
  canCancelRequest,
  canDeleteTool,
  canEditTool,
  canRequestTool,
  canTransitionLoan,
  canViewLoan,
  type Actor,
} from "../../convex/lib/permissions";
import type { LoanStatus } from "../../convex/lib/validators";

const owner: Actor = { _id: "owner", role: "user" };
const borrower: Actor = { _id: "borrower", role: "user" };
const stranger: Actor = { _id: "stranger", role: "user" };
const admin: Actor = { _id: "admin", role: "admin" };

const tool = { ownerId: "owner" };
const loan = (status: LoanStatus) => ({ ownerId: "owner", borrowerId: "borrower", status });

describe("tool permissions", () => {
  it("only the owner can edit", () => {
    expect(canEditTool(owner, tool)).toBe(true);
    expect(canEditTool(stranger, tool)).toBe(false);
    expect(canEditTool(admin, tool)).toBe(false);
  });

  it("the owner and admins can delete", () => {
    expect(canDeleteTool(owner, tool)).toBe(true);
    expect(canDeleteTool(admin, tool)).toBe(true);
    expect(canDeleteTool(stranger, tool)).toBe(false);
  });

  it("you cannot request your own tool", () => {
    expect(canRequestTool(owner, tool)).toBe(false);
    expect(canRequestTool(borrower, tool)).toBe(true);
  });
});

describe("loan visibility", () => {
  it("is limited to the two parties and admins", () => {
    expect(canViewLoan(owner, loan("requested"))).toBe(true);
    expect(canViewLoan(borrower, loan("requested"))).toBe(true);
    expect(canViewLoan(admin, loan("requested"))).toBe(true);
    expect(canViewLoan(stranger, loan("requested"))).toBe(false);
  });
});

describe("loan transitions", () => {
  const allowed: [LoanStatus, LoanStatus][] = [
    ["requested", "approved"],
    ["requested", "declined"],
    ["approved", "returned"],
  ];
  const all: LoanStatus[] = ["requested", "approved", "declined", "returned"];

  it.each(allowed)("owner can move %s -> %s", (from, to) => {
    expect(canTransitionLoan(owner, loan(from), to)).toBe(true);
  });

  it("owner cannot make any other transition", () => {
    for (const from of all) {
      for (const to of all) {
        const ok = allowed.some(([f, t]) => f === from && t === to);
        expect(canTransitionLoan(owner, loan(from), to)).toBe(ok);
      }
    }
  });

  it("borrowers, strangers and admins cannot change status", () => {
    for (const actor of [borrower, stranger, admin]) {
      expect(canTransitionLoan(actor, loan("requested"), "approved")).toBe(false);
      expect(canTransitionLoan(actor, loan("approved"), "returned")).toBe(false);
    }
  });

  it("only the borrower can cancel, and only while pending", () => {
    expect(canCancelRequest(borrower, loan("requested"))).toBe(true);
    expect(canCancelRequest(borrower, loan("approved"))).toBe(false);
    expect(canCancelRequest(owner, loan("requested"))).toBe(false);
  });
});
