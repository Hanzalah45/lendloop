"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { LoanCard } from "@/components/loan-card";
import { Empty, ErrorText, Loading, PageHeader } from "@/components/ui";
import { errorMessage } from "@/lib/format";

type OwnerAction = "approved" | "declined" | "returned";

export default function IncomingRequestsPage() {
  const loans = useQuery(api.loans.incoming);
  const setStatus = useMutation(api.loans.setStatus);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Id<"loans"> | null>(null);

  async function act(loanId: Id<"loans">, status: OwnerAction) {
    setError(null);
    setBusy(loanId);
    try {
      await setStatus({ loanId, status });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader title="Incoming requests" />
      <ErrorText message={error} />
      {loans === undefined ? (
        <Loading />
      ) : loans.length === 0 ? (
        <Empty>Nobody has asked to borrow your tools yet.</Empty>
      ) : (
        <ul className="space-y-3">
          {loans.map((loan) => {
            const disabled = busy === loan._id;
            return (
              <LoanCard
                key={loan._id}
                loan={loan}
                subtitle={`for ${loan.borrowerName}`}
                actions={
                  loan.status === "requested" ? (
                    <>
                      <button
                        className="btn-primary"
                        disabled={disabled}
                        onClick={() => act(loan._id, "approved")}
                      >
                        Approve
                      </button>
                      <button
                        className="btn-secondary"
                        disabled={disabled}
                        onClick={() => act(loan._id, "declined")}
                      >
                        Decline
                      </button>
                    </>
                  ) : loan.status === "approved" ? (
                    <button
                      className="btn-secondary"
                      disabled={disabled}
                      onClick={() => act(loan._id, "returned")}
                    >
                      Mark returned
                    </button>
                  ) : null
                }
              />
            );
          })}
        </ul>
      )}
    </>
  );
}
