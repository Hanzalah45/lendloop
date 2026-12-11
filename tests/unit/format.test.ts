import { ConvexError } from "convex/values";
import { describe, expect, it } from "vitest";
import {
  dayCount,
  errorDetails,
  errorMessage,
  formatDate,
  formatRange,
  timeAgo,
  validateDates,
} from "@/lib/format";

describe("timeAgo", () => {
  const now = Date.UTC(2026, 5, 10, 12);

  it.each([
    [now - 30_000, "just now"],
    [now - 5 * 60_000, "5 minutes ago"],
    [now - 3 * 3_600_000, "3 hours ago"],
    [now - 24 * 3_600_000, "yesterday"],
    [now - 2 * 24 * 3_600_000, "2 days ago"],
  ])("formats %d", (ts, expected) => {
    expect(timeAgo(ts, now)).toBe(expected);
  });
});

describe("dates", () => {
  it("formats in UTC so the day never shifts", () => {
    expect(formatDate("2026-06-01")).toBe("1 Jun");
  });

  it("collapses a one day range", () => {
    expect(formatRange("2026-06-01", "2026-06-01")).toBe("1 Jun");
    expect(formatRange("2026-06-01", "2026-06-03")).toBe("1 Jun to 3 Jun");
  });
});

describe("errorMessage", () => {
  it("shows messages from our ConvexErrors", () => {
    expect(errorMessage(new ConvexError({ code: "FORBIDDEN", message: "Admins only." }))).toBe(
      "Admins only.",
    );
    expect(errorMessage(new ConvexError("Plain text"))).toBe("Plain text");
  });

  it("hides anything else", () => {
    expect(errorMessage(new Error("db connection string leaked"))).toBe(
      "Something went wrong. Please try again.",
    );
  });
});

describe("errorDetails", () => {
  it("passes through the field a server error belongs to", () => {
    expect(
      errorDetails(
        new ConvexError({ code: "BAD_REQUEST", message: "Give the tool a name.", field: "name" }),
      ),
    ).toEqual({ message: "Give the tool a name.", field: "name" });
    expect(errorDetails(new ConvexError({ code: "FORBIDDEN", message: "Admins only." }))).toEqual({
      message: "Admins only.",
    });
  });
});

describe("dayCount", () => {
  it("counts both ends", () => {
    expect(dayCount("2026-06-01", "2026-06-01")).toBe(1);
    expect(dayCount("2026-06-01", "2026-06-03")).toBe(3);
  });
});

describe("validateDates", () => {
  const today = "2026-06-10";

  it("accepts a valid range", () => {
    expect(validateDates("2026-06-10", "2026-06-12", today)).toEqual({});
  });

  it("puts each problem on the right field", () => {
    expect(validateDates("", "", today)).toEqual({
      startDate: "Pick a start date.",
      endDate: "Pick a return date.",
    });
    expect(validateDates("2026-06-09", "2026-06-12", today)).toEqual({
      startDate: "The start date cannot be in the past.",
    });
    expect(validateDates("2026-06-12", "2026-06-11", today)).toEqual({
      endDate: "The return date must be on or after the start date.",
    });
    expect(validateDates("2026-06-10", "2026-07-10", today)).toEqual({
      endDate: "Loans can be at most 30 days.",
    });
  });
});
