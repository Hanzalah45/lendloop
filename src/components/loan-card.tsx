import type { FunctionReturnType } from "convex/server";
import type { ReactNode } from "react";
import type { api } from "../../convex/_generated/api";
import { ActivityList, StatusBadge } from "@/components/ui";
import { formatRange } from "@/lib/format";

export type LoanView = FunctionReturnType<typeof api.loans.myRequests>[number];

export function LoanCard({
  loan,
  subtitle,
  actions,
}: {
  loan: LoanView;
  subtitle: string;
  actions?: ReactNode;
}) {
  return (
    <li className="card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-medium">{loan.toolName}</h2>
            <StatusBadge status={loan.status} overdue={loan.overdue} />
          </div>
          <p className="text-xs text-stone-500">
            {formatRange(loan.startDate, loan.endDate)} · {subtitle}
          </p>
          <ActivityList items={loan.activity} />
        </div>
        {actions && <div className="flex gap-2">{actions}</div>}
      </div>
    </li>
  );
}
