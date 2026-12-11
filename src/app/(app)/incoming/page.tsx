"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { Empty, PageTitle, RowsSkeleton } from "@/components/bits";
import { LoanRow, LoanSection, type LoanView } from "@/components/loan-row";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { errorMessage, formatRange } from "@/lib/format";

type OwnerAction = "approved" | "declined" | "returned";

const DONE: Record<OwnerAction, (l: LoanView) => string> = {
  approved: (l) => `Approved. ${l.borrowerName} has been told.`,
  declined: (l) => `Declined. ${l.borrowerName} has been told.`,
  returned: (l) => `The ${l.toolName} is back and available again.`,
};

export default function IncomingRequestsPage() {
  const loans = useQuery(api.loans.incoming);
  const setStatus = useMutation(api.loans.setStatus);
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState<Id<"loans"> | null>(null);

  async function act(loan: LoanView, status: OwnerAction) {
    if (status === "declined") {
      const ok = await confirm({
        title: `Decline ${loan.borrowerName}'s request?`,
        description: `${loan.toolName}, ${formatRange(loan.startDate, loan.endDate)}. They will get a message.`,
        confirmLabel: "Decline",
        tone: "danger",
      });
      if (!ok) return;
    }
    setBusy(loan._id);
    try {
      await setStatus({ loanId: loan._id, status });
      toast(DONE[status](loan));
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setBusy(null);
    }
  }

  const waiting = (loans ?? []).filter((l) => l.status === "requested");
  const out = (loans ?? [])
    .filter((l) => l.status === "approved")
    .sort(
      (a, b) => Number(b.overdue) - Number(a.overdue) || a.startDate.localeCompare(b.startDate),
    );
  const history = (loans ?? []).filter((l) => l.status === "declined" || l.status === "returned");

  return (
    <>
      <PageTitle title="Incoming requests" sub="Neighbors asking to borrow your things." />
      {loans === undefined ? (
        <RowsSkeleton />
      ) : loans.length === 0 ? (
        <Empty
          title="No requests yet"
          text="When someone asks to borrow one of your tools, it shows up here."
        />
      ) : (
        <div className="space-y-12">
          {waiting.length > 0 && (
            <LoanSection title="Waiting for your answer">
              {waiting.map((loan) => (
                <LoanRow
                  key={loan._id}
                  loan={loan}
                  who={`asked by ${loan.borrowerName}`}
                  actions={
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy === loan._id}
                        onClick={() => act(loan, "declined")}
                      >
                        Decline
                      </Button>
                      <Button
                        size="sm"
                        loading={busy === loan._id}
                        onClick={() => act(loan, "approved")}
                      >
                        Approve
                      </Button>
                    </>
                  }
                />
              ))}
            </LoanSection>
          )}
          {out.length > 0 && (
            <LoanSection title="Approved loans">
              {out.map((loan) => (
                <LoanRow
                  key={loan._id}
                  loan={loan}
                  who={`with ${loan.borrowerName}`}
                  actions={
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busy === loan._id}
                      onClick={() => act(loan, "returned")}
                    >
                      Mark returned
                    </Button>
                  }
                />
              ))}
            </LoanSection>
          )}
          {history.length > 0 && (
            <LoanSection title="History">
              {history.map((loan) => (
                <LoanRow key={loan._id} loan={loan} who={loan.borrowerName} />
              ))}
            </LoanSection>
          )}
        </div>
      )}
    </>
  );
}
