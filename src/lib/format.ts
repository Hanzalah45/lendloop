import { ConvexError } from "convex/values";
import type { ToolCategory, ToolCondition } from "../../convex/lib/validators";

export const CATEGORY_LABELS: Record<ToolCategory, string> = {
  power_tools: "Power tools",
  hand_tools: "Hand tools",
  garden: "Garden",
  kitchen: "Kitchen",
  camping: "Camping",
  cleaning: "Cleaning",
  other: "Other",
};

export const CONDITION_LABELS: Record<ToolCondition, string> = {
  new: "Like new",
  good: "Good",
  fair: "Fair",
  worn: "Well used",
};

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
];

/** "2 days ago", "in 3 hours", "just now". */
export function timeAgo(timestamp: number, now: number = Date.now()): string {
  const diff = timestamp - now;
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  for (const [unit, ms] of UNITS) {
    if (Math.abs(diff) >= ms) return rtf.format(Math.round(diff / ms), unit);
  }
  return "just now";
}

export function formatDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function formatRange(start: string, end: string): string {
  return start === end ? formatDate(start) : `${formatDate(start)} to ${formatDate(end)}`;
}

const FALLBACK = "Something went wrong. Please try again.";

/** Our validation message plus the form field it belongs to, if the server named one. */
export function errorDetails(err: unknown): { message: string; field?: string } {
  if (err instanceof ConvexError) {
    const data = err.data as { message?: unknown; field?: unknown } | string;
    if (typeof data === "string") return { message: data };
    if (typeof data?.message === "string") {
      return typeof data.field === "string"
        ? { message: data.message, field: data.field }
        : { message: data.message };
    }
  }
  return { message: FALLBACK };
}

/** Shows our own validation messages and hides anything internal. */
export function errorMessage(err: unknown): string {
  return errorDetails(err).message;
}

/** Inclusive number of days in a date range, e.g. the same day is 1 day. */
export function dayCount(start: string, end: string): number {
  return (
    Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1
  );
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

export const ACTIVITY_LABELS = {
  request_notification: "Notification",
  overdue_reminder: "Reminder",
  workflow_error: "Workflow error",
} as const;

/** Today in the browser's time zone, as YYYY-MM-DD. */
export function localToday(): string {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** Client-side checks that mirror the server rules, so mistakes show before submitting. */
export function validateDates(start: string, end: string, today: string) {
  const errors: { startDate?: string; endDate?: string } = {};
  if (!start) errors.startDate = "Pick a start date.";
  else if (start < today) errors.startDate = "The start date cannot be in the past.";
  if (!end) errors.endDate = "Pick a return date.";
  else if (start && end < start)
    errors.endDate = "The return date must be on or after the start date.";
  else if (start && dayCount(start, end) > 30) errors.endDate = "Loans can be at most 30 days.";
  return errors;
}
