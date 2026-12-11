import type { ReactNode } from "react";
import type { LoanStatus } from "../../convex/lib/validators";
import { ACTIVITY_LABELS, timeAgo } from "@/lib/format";

export function PageHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex items-center justify-between gap-3">
      <h1 className="text-xl font-semibold">{title}</h1>
      {action}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="card text-sm text-stone-500">{children}</p>;
}

export function Loading() {
  return <p className="text-sm text-stone-500">Loading...</p>;
}

export function ErrorText({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-2 text-sm text-red-700">
      {message}
    </p>
  );
}

const STATUS_STYLES: Record<LoanStatus | "overdue", string> = {
  requested: "bg-amber-50 text-amber-800",
  approved: "bg-brand-50 text-brand-700",
  declined: "bg-stone-100 text-stone-600",
  returned: "bg-sky-50 text-sky-700",
  overdue: "bg-red-50 text-red-700",
};

export function StatusBadge({ status, overdue }: { status: LoanStatus; overdue?: boolean }) {
  const key = overdue ? "overdue" : status;
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[key]}`}>
      {overdue ? "Overdue" : status[0].toUpperCase() + status.slice(1)}
    </span>
  );
}

type Activity = {
  kind: keyof typeof ACTIVITY_LABELS;
  status: "sent" | "failed";
  at: number;
};

export function ActivityList({ items }: { items: Activity[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="mt-2 space-y-0.5 text-xs text-stone-500">
      {items.map((item, i) => (
        <li key={i}>
          {ACTIVITY_LABELS[item.kind]} {item.status === "sent" ? "sent" : "failed"}{" "}
          {timeAgo(item.at)}
        </li>
      ))}
    </ul>
  );
}
