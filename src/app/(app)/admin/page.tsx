"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { useViewer } from "@/components/app-shell";
import { LoanCard } from "@/components/loan-card";
import { Empty, ErrorText, Loading, PageHeader } from "@/components/ui";
import { ACTIVITY_LABELS, CATEGORY_LABELS, errorMessage, timeAgo } from "@/lib/format";

export default function AdminPage() {
  const viewer = useViewer();
  if (viewer.role !== "admin") return <Empty>This page is for admins only.</Empty>;
  return <AdminDashboard />;
}

function AdminDashboard() {
  const tools = useQuery(api.tools.list, {});
  const loans = useQuery(api.loans.listAll);
  const users = useQuery(api.users.listForAdmin);
  const failures = useQuery(api.automation.recentFailures);
  const removeTool = useMutation(api.tools.remove);
  const setTrusted = useMutation(api.users.setTrustedLender);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function remove(toolId: Id<"tools">, name: string) {
    if (!window.confirm(`Remove "${name}"? This cannot be undone.`)) return;
    await run(() => removeTool({ toolId }));
  }

  return (
    <div className="space-y-10">
      <ErrorText message={error} />

      <section>
        <PageHeader title="Automation failures" />
        {failures === undefined ? (
          <Loading />
        ) : failures.length === 0 ? (
          <Empty>No failed notifications, reminders or workflow runs.</Empty>
        ) : (
          <ul className="space-y-2">
            {failures.map((f) => (
              <li key={f._id} className="card text-sm">
                <span className="font-medium text-red-700">{ACTIVITY_LABELS[f.kind]}</span>{" "}
                <span className="text-stone-500">{timeAgo(f.at)}</span>
                {f.detail && <p className="mt-1 text-xs text-stone-600">{f.detail}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <PageHeader title="Lenders" />
        {users === undefined ? (
          <Loading />
        ) : (
          <ul className="space-y-2">
            {users.map((u) => (
              <li key={u._id} className="card flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium">
                    {u.name}{" "}
                    {u.role === "admin" && <span className="text-xs text-stone-500">(admin)</span>}
                  </p>
                  <p className="text-xs text-stone-500">{u.email}</p>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={u.trustedLender}
                    onChange={(e) =>
                      run(() => setTrusted({ userId: u._id, trusted: e.target.checked }))
                    }
                  />
                  Trusted Lender
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <PageHeader title="All listings" />
        {tools === undefined ? (
          <Loading />
        ) : tools.length === 0 ? (
          <Empty>No listings.</Empty>
        ) : (
          <ul className="space-y-2">
            {tools.map((t) => (
              <li key={t._id} className="card flex items-center justify-between gap-2">
                <p>
                  <span className="font-medium">{t.name}</span>{" "}
                  <span className="text-xs text-stone-500">
                    {CATEGORY_LABELS[t.category]} / {t.ownerName}
                  </span>
                </p>
                <button className="btn-danger" onClick={() => remove(t._id, t.name)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <PageHeader title="All loans" />
        {loans === undefined ? (
          <Loading />
        ) : loans.length === 0 ? (
          <Empty>No loans yet.</Empty>
        ) : (
          <ul className="space-y-2">
            {loans.map((loan) => (
              <LoanCard
                key={loan._id}
                loan={loan}
                subtitle={`${loan.ownerName} to ${loan.borrowerName}`}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
