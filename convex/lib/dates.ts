const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Returns true for a real calendar date in YYYY-MM-DD form (rejects 2026-02-30). */
export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function toIsoDate(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}

export const MAX_LOAN_DAYS = 30;

export type DateRangeError = "invalid_format" | "end_before_start" | "starts_in_past" | "too_long";

/**
 * Validates a borrow request range. Both ends are inclusive.
 * `today` is passed in so the rule is deterministic and easy to test.
 */
export function validateLoanRange(
  startDate: string,
  endDate: string,
  today: string,
): DateRangeError | null {
  if (!isIsoDate(startDate) || !isIsoDate(endDate)) return "invalid_format";
  if (endDate < startDate) return "end_before_start";
  if (startDate < today) return "starts_in_past";
  if (daysBetween(startDate, endDate) + 1 > MAX_LOAN_DAYS) return "too_long";
  return null;
}

/** Whole days from `a` to `b` (b - a). Works because ISO dates compare lexically. */
export function daysBetween(a: string, b: string): number {
  const from = Date.parse(`${a}T00:00:00Z`);
  const to = Date.parse(`${b}T00:00:00Z`);
  return Math.round((to - from) / DAY_MS);
}

export function rangesOverlap(
  a: { startDate: string; endDate: string },
  b: { startDate: string; endDate: string },
): boolean {
  return a.startDate <= b.endDate && b.startDate <= a.endDate;
}

/** A loan is overdue once its last day has passed and the tool was not returned. */
export function isOverdue(loan: { status: string; endDate: string }, today: string): boolean {
  return loan.status === "approved" && loan.endDate < today;
}
