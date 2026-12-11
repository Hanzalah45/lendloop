import type { ReactNode } from "react";
import type { LoanStatus } from "../../convex/lib/validators";

export function PageTitle({
  title,
  sub,
  action,
}: {
  title: string;
  sub?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[28px] leading-tight font-semibold">{title}</h1>
        {sub && <p className="mt-1 text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function SectionHeading({ children }: { children: ReactNode }) {
  return <h2 className="mb-1 text-lg font-semibold">{children}</h2>;
}

const STATUS: Record<LoanStatus | "overdue", { label: string; dot: string }> = {
  requested: { label: "Pending", dot: "bg-amber-500" },
  approved: { label: "Approved", dot: "bg-brand" },
  declined: { label: "Declined", dot: "bg-muted/50" },
  returned: { label: "Returned", dot: "bg-sky-600" },
  overdue: { label: "Overdue", dot: "bg-red-600" },
};

export function StatusText({
  status,
  overdue,
  onLoan,
}: {
  status: LoanStatus;
  overdue?: boolean;
  /** Approved and the start date has arrived, so the tool is with the borrower. */
  onLoan?: boolean;
}) {
  const s = overdue
    ? STATUS.overdue
    : status === "approved" && onLoan
      ? { label: "On loan", dot: "bg-brand" }
      : STATUS[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-sm ${overdue ? "font-medium text-red-700" : "text-ink"}`}
    >
      <span className={`h-2 w-2 rounded-full ${s.dot}`} aria-hidden />
      {s.label}
    </span>
  );
}

export function Availability({ available, until }: { available: boolean; until?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`h-2 w-2 rounded-full ${available ? "bg-brand" : "bg-amber-500"}`}
        aria-hidden
      />
      {available ? "Available" : `Out until ${until}`}
    </span>
  );
}

export function Initial({ name, size = "sm" }: { name: string; size?: "sm" | "lg" }) {
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-soft font-medium text-ink ${
        size === "sm" ? "h-6 w-6 text-xs" : "h-10 w-10 text-sm"
      }`}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function Empty({
  title,
  text,
  action,
}: {
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-6 py-14 text-center">
      <p className="text-lg font-semibold">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-muted">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function GridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-2 gap-x-5 gap-y-8 md:grid-cols-3"
      aria-busy="true"
      aria-label="Loading"
    >
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="animate-pulse">
          <div className="aspect-[4/3] rounded-xl bg-soft" />
          <div className="mt-3 h-4 w-2/3 rounded bg-soft" />
          <div className="mt-2 h-3 w-1/3 rounded bg-soft" />
        </div>
      ))}
    </div>
  );
}

export function RowsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="divide-y divide-line" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex animate-pulse gap-4 py-5">
          <div className="h-16 w-16 rounded-lg bg-soft" />
          <div className="flex-1 space-y-2 pt-1">
            <div className="h-4 w-1/3 rounded bg-soft" />
            <div className="h-3 w-1/4 rounded bg-soft" />
          </div>
        </div>
      ))}
    </div>
  );
}
