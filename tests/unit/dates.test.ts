import { describe, expect, it } from "vitest";
import {
  daysBetween,
  isIsoDate,
  isOverdue,
  rangesOverlap,
  toIsoDate,
  validateLoanRange,
} from "../../convex/lib/dates";

describe("isIsoDate", () => {
  it.each(["2026-01-01", "2028-02-29", "2026-12-31"])("accepts %s", (d) => {
    expect(isIsoDate(d)).toBe(true);
  });

  it.each(["2026-02-30", "2027-02-29", "2026-1-01", "01-01-2026", "", "2026-13-01", "tomorrow"])(
    "rejects %j",
    (d) => {
      expect(isIsoDate(d)).toBe(false);
    },
  );
});

describe("toIsoDate", () => {
  it("formats in UTC", () => {
    expect(toIsoDate(Date.UTC(2026, 11, 31, 23, 59))).toBe("2026-12-31");
  });
});

describe("validateLoanRange", () => {
  const today = "2026-06-10";

  it("accepts a single day starting today", () => {
    expect(validateLoanRange(today, today, today)).toBeNull();
  });

  it("accepts exactly 30 days", () => {
    expect(validateLoanRange("2026-06-10", "2026-07-09", today)).toBeNull();
  });

  it("rejects 31 days", () => {
    expect(validateLoanRange("2026-06-10", "2026-07-10", today)).toBe("too_long");
  });

  it("rejects an end before the start", () => {
    expect(validateLoanRange("2026-06-12", "2026-06-11", today)).toBe("end_before_start");
  });

  it("rejects a start in the past", () => {
    expect(validateLoanRange("2026-06-09", "2026-06-12", today)).toBe("starts_in_past");
  });

  it("rejects invalid dates before anything else", () => {
    expect(validateLoanRange("2026-02-30", "2026-03-01", today)).toBe("invalid_format");
  });
});

describe("daysBetween", () => {
  it("counts across month and DST boundaries", () => {
    expect(daysBetween("2026-03-28", "2026-04-02")).toBe(5);
    expect(daysBetween("2026-10-24", "2026-10-26")).toBe(2);
    expect(daysBetween("2026-06-10", "2026-06-10")).toBe(0);
  });
});

describe("rangesOverlap", () => {
  const a = { startDate: "2026-06-10", endDate: "2026-06-12" };

  it("treats both ends as inclusive", () => {
    expect(rangesOverlap(a, { startDate: "2026-06-12", endDate: "2026-06-14" })).toBe(true);
    expect(rangesOverlap(a, { startDate: "2026-06-08", endDate: "2026-06-10" })).toBe(true);
  });

  it("is false for back to back ranges", () => {
    expect(rangesOverlap(a, { startDate: "2026-06-13", endDate: "2026-06-14" })).toBe(false);
  });

  it("detects containment both ways", () => {
    expect(rangesOverlap(a, { startDate: "2026-06-01", endDate: "2026-06-30" })).toBe(true);
    expect(rangesOverlap({ startDate: "2026-06-01", endDate: "2026-06-30" }, a)).toBe(true);
  });
});

describe("isOverdue", () => {
  it("is overdue only for approved loans after the last day", () => {
    expect(isOverdue({ status: "approved", endDate: "2026-06-09" }, "2026-06-10")).toBe(true);
    expect(isOverdue({ status: "approved", endDate: "2026-06-10" }, "2026-06-10")).toBe(false);
    expect(isOverdue({ status: "returned", endDate: "2026-06-01" }, "2026-06-10")).toBe(false);
    expect(isOverdue({ status: "requested", endDate: "2026-06-01" }, "2026-06-10")).toBe(false);
  });
});
