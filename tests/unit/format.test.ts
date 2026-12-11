import { ConvexError } from "convex/values";
import { describe, expect, it } from "vitest";
import { errorMessage, formatDate, formatRange, timeAgo } from "@/lib/format";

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
