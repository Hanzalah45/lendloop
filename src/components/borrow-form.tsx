"use client";

import { useMutation } from "convex/react";
import { useState, type FormEvent } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { ErrorText } from "@/components/ui";
import { errorMessage } from "@/lib/format";

function todayLocal(): string {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export function BorrowForm({ toolId, onDone }: { toolId: Id<"tools">; onDone: () => void }) {
  const requestLoan = useMutation(api.loans.request);
  const today = todayLocal();
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      await requestLoan({ toolId, startDate, endDate });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  if (sent) {
    return (
      <p className="text-sm text-brand-700">
        Request sent. You can follow it under My requests.{" "}
        <button className="underline" onClick={onDone}>
          Close
        </button>
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <label className="text-xs text-stone-600">
        From
        <input
          type="date"
          className="input mt-1"
          min={today}
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          required
        />
      </label>
      <label className="text-xs text-stone-600">
        To
        <input
          type="date"
          className="input mt-1"
          min={startDate}
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          required
        />
      </label>
      <button className="btn-primary" disabled={pending}>
        {pending ? "Sending..." : "Send request"}
      </button>
      <button type="button" className="btn-secondary" onClick={onDone}>
        Cancel
      </button>
      <ErrorText message={error} />
    </form>
  );
}
