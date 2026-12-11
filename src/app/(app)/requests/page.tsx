"use client";

import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { api } from "../../../../convex/_generated/api";
import { Empty, PageTitle, RowsSkeleton } from "@/components/bits";
import { LoanRow, LoanSection, type LoanView } from "@/components/loan-row";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { errorMessage } from "@/lib/format";

export default function MyRequestsPage() {
  const loans = useQuery(api.loans.myRequests);
  const cancel = useMutation(api.loans.cancel);
  const confirm = useConfirm();
  const toast = useToast();

  async function onCancel(loan: LoanView) {
    const ok = await confirm({
      title: "Cancel this request?",
      description: `${loan.ownerName} will no longer see your request for the ${loan.toolName}.`,
      confirmLabel: "Cancel request",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await cancel({ loanId: loan._id });
      toast("Request cancelled.");
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  }

  const active = (loans ?? [])
    .filter((l) => l.status === "requested" || l.status === "approved")
    .sort(
      (a, b) => Number(b.overdue) - Number(a.overdue) || a.startDate.localeCompare(b.startDate),
    );
  const past = (loans ?? []).filter((l) => l.status === "declined" || l.status === "returned");

  return (
    <>
      <PageTitle title="My requests" sub="What you asked to borrow, and where it stands." />
      {loans === undefined ? (
        <RowsSkeleton />
      ) : loans.length === 0 ? (
        <Empty
          title="You have not borrowed anything yet"
          text="Find something on the shelf and ask the owner for the days you need."
          action={
            <Link href="/tools">
              <Button>Browse tools</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-12">
          {active.length > 0 && (
            <LoanSection title="Current">
              {active.map((loan) => (
                <LoanRow
                  key={loan._id}
                  loan={loan}
                  who={`from ${loan.ownerName}`}
                  actions={
                    loan.status === "requested" && (
                      <Button size="sm" variant="secondary" onClick={() => onCancel(loan)}>
                        Cancel request
                      </Button>
                    )
                  }
                />
              ))}
            </LoanSection>
          )}
          {past.length > 0 && (
            <LoanSection title="Past">
              {past.map((loan) => (
                <LoanRow key={loan._id} loan={loan} who={`from ${loan.ownerName}`} />
              ))}
            </LoanSection>
          )}
        </div>
      )}
    </>
  );
}
