"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { LoanCard } from "@/components/loan-card";
import { Empty, ErrorText, Loading, PageHeader } from "@/components/ui";
import { errorMessage } from "@/lib/format";

export default function MyRequestsPage() {
  const loans = useQuery(api.loans.myRequests);
  const cancel = useMutation(api.loans.cancel);
  const [error, setError] = useState<string | null>(null);

  async function onCancel(loanId: Id<"loans">) {
    setError(null);
    try {
      await cancel({ loanId });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <>
      <PageHeader title="My requests" />
      <ErrorText message={error} />
      {loans === undefined ? (
        <Loading />
      ) : loans.length === 0 ? (
        <Empty>You have not asked to borrow anything yet.</Empty>
      ) : (
        <ul className="space-y-3">
          {loans.map((loan) => (
            <LoanCard
              key={loan._id}
              loan={loan}
              subtitle={`from ${loan.ownerName}`}
              actions={
                loan.status === "requested" && (
                  <button className="btn-secondary" onClick={() => onCancel(loan._id)}>
                    Cancel request
                  </button>
                )
              }
            />
          ))}
        </ul>
      )}
    </>
  );
}
