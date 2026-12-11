import type { FunctionReturnType } from "convex/server";
import Link from "next/link";
import type { ReactNode } from "react";
import type { api } from "../../convex/_generated/api";
import { StatusText } from "@/components/bits";
import { ToolImage } from "@/components/tool-image";
import { ACTIVITY_LABELS, dayCount, formatRange, localToday, plural, timeAgo } from "@/lib/format";

export type LoanView = FunctionReturnType<typeof api.loans.myRequests>[number];

export function LoanRow({
  loan,
  who,
  actions,
}: {
  loan: LoanView;
  who: string;
  actions?: ReactNode;
}) {
  const image = (
    <ToolImage
      url={loan.toolImageUrl}
      category={loan.toolCategory}
      name={loan.toolName}
      className="h-16 w-20 rounded-lg"
      compact
    />
  );
  const onLoan = loan.status === "approved" && loan.startDate <= localToday();
  return (
    <li className="flex items-start gap-4 py-5 sm:items-center">
      {loan.toolId ? (
        <Link href={`/tools/${loan.toolId}`} className="shrink-0">
          {image}
        </Link>
      ) : (
        <div className="shrink-0">{image}</div>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            {loan.toolId ? (
              <Link href={`/tools/${loan.toolId}`} className="font-medium hover:underline">
                {loan.toolName}
              </Link>
            ) : (
              <span className="font-medium">{loan.toolName}</span>
            )}
            <StatusText status={loan.status} overdue={loan.overdue} onLoan={onLoan} />
          </div>
          <p className="mt-0.5 text-sm text-muted">
            {formatRange(loan.startDate, loan.endDate)},{" "}
            {plural(dayCount(loan.startDate, loan.endDate), "day")} / {who}
          </p>
          {loan.activity.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-sm">
              {loan.activity.map((a, i) => (
                <li key={i} className={a.status === "failed" ? "text-red-700" : "text-muted"}>
                  {ACTIVITY_LABELS[a.kind]} {a.status === "sent" ? "sent" : "failed"}{" "}
                  {timeAgo(a.at)}
                </li>
              ))}
            </ul>
          )}
        </div>
        {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
      </div>
    </li>
  );
}

export function LoanSection({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: string;
  children: ReactNode;
}) {
  return (
    <section>
      <h2 className="text-lg font-semibold">{title}</h2>
      {sub && <p className="text-sm text-muted">{sub}</p>}
      <ul className="mt-2 divide-y divide-line border-y border-line">{children}</ul>
    </section>
  );
}
