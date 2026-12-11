"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { useViewer } from "@/components/app-shell";
import { Empty, Initial, PageTitle, StatusText } from "@/components/bits";
import { ToolImage } from "@/components/tool-image";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import {
  ACTIVITY_LABELS,
  CATEGORY_LABELS,
  errorMessage,
  formatRange,
  localToday,
  timeAgo,
} from "@/lib/format";

export default function AdminPage() {
  const viewer = useViewer();
  if (viewer.role !== "admin") {
    return (
      <Empty
        title="Admins only"
        text="This page is for LendLoop admins. Ask an admin if you think you need access."
      />
    );
  }
  return <AdminDashboard />;
}

function Stat({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: number | undefined;
  tone?: "default" | "red";
}) {
  return (
    <div className="rounded-xl bg-soft p-4">
      <p className="text-sm text-muted">{label}</p>
      <p
        className={`mt-1 text-3xl font-semibold tabular-nums ${tone === "red" && value ? "text-red-700" : ""}`}
      >
        {value ?? "-"}
      </p>
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 rounded-full transition ${checked ? "bg-brand" : "bg-line"}`}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition ${checked ? "translate-x-5" : ""}`}
      />
    </button>
  );
}

function AdminDashboard() {
  const tools = useQuery(api.tools.list, {});
  const loans = useQuery(api.loans.listAll);
  const today = localToday();
  const users = useQuery(api.users.listForAdmin);
  const failures = useQuery(api.automation.recentFailures);
  const removeTool = useMutation(api.tools.remove);
  const setTrusted = useMutation(api.users.setTrustedLender);
  const confirm = useConfirm();
  const toast = useToast();

  async function remove(toolId: Id<"tools">, name: string) {
    const ok = await confirm({
      title: `Remove ${name}?`,
      description:
        "As an admin you can remove any listing. Pending requests are declined. This cannot be undone.",
      confirmLabel: "Remove listing",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await removeTool({ toolId });
      toast(`${name} was removed from the board.`);
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  }

  async function trust(userId: Id<"users">, name: string, trusted: boolean) {
    try {
      await setTrusted({ userId, trusted });
      toast(
        trusted ? `${name} is now a Trusted lender.` : `${name} is no longer a Trusted lender.`,
      );
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  }

  const activeLoans = loans?.filter((l) => l.status === "approved").length;
  const overdue = loans?.filter((l) => l.overdue).length;

  return (
    <>
      <PageTitle
        title="Admin"
        sub="Moderate listings, see every loan and keep an eye on the automations."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Tools listed" value={tools?.length} />
        <Stat label="Out on loan" value={activeLoans} />
        <Stat label="Overdue" value={overdue} tone="red" />
        <Stat label="Automation failures" value={failures?.length} tone="red" />
      </div>

      <div className="mt-10 space-y-10">
        <section>
          <h2 className="mb-3 text-lg font-semibold">Automation failures</h2>
          {failures && failures.length === 0 ? (
            <p className="border-y border-line py-4 text-muted">
              All notifications, reminders and workflow runs went through.
            </p>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {failures?.map((f) => (
                <li key={f._id} className="flex items-start gap-3 py-4">
                  <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-red-600" aria-hidden />
                  <div className="min-w-0">
                    <p className="font-medium">
                      {ACTIVITY_LABELS[f.kind]}{" "}
                      <span className="font-normal text-muted">{timeAgo(f.at)}</span>
                    </p>
                    {f.detail && (
                      <p className="mt-0.5 text-sm break-words text-muted">{f.detail}</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-lg font-semibold">Lenders</h2>
          <ul className="divide-y divide-line border-y border-line">
            {users?.map((u) => (
              <li key={u._id} className="flex items-center justify-between gap-3 py-4">
                <div className="flex min-w-0 items-center gap-3">
                  <Initial name={u.name} size="lg" />
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {u.name}
                      {u.role === "admin" && (
                        <span className="ml-2 text-sm font-normal text-muted">admin</span>
                      )}
                    </p>
                    <p className="truncate text-sm text-muted">{u.email}</p>
                  </div>
                </div>
                <label className="flex items-center gap-3 text-sm text-muted">
                  <span className="hidden sm:inline">Trusted lender</span>
                  <Toggle
                    checked={u.trustedLender}
                    label={`Trusted lender: ${u.name}`}
                    onChange={(v) => trust(u._id, u.name, v)}
                  />
                </label>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="mb-3 text-lg font-semibold">All listings</h2>
          <ul className="divide-y divide-line border-y border-line">
            {tools?.map((t) => (
              <li key={t._id} className="flex items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <ToolImage
                    url={t.imageUrl}
                    category={t.category}
                    name={t.name}
                    className="h-12 w-14 rounded-md"
                    compact
                  />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{t.name}</p>
                    <p className="text-sm text-muted">
                      {CATEGORY_LABELS[t.category]} / {t.ownerName}
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="danger-text"
                  className="-mr-3"
                  onClick={() => remove(t._id, t.name)}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="mb-3 text-lg font-semibold">All loans</h2>
          <div className="overflow-x-auto border-y border-line">
            <table className="w-full min-w-[640px] text-left text-sm [&_td:first-child]:pl-0 [&_th:first-child]:pl-0">
              <thead className="border-b border-line text-muted">
                <tr>
                  <th className="px-3 py-3 font-medium">Tool</th>
                  <th className="px-3 py-3 font-medium">Owner</th>
                  <th className="px-3 py-3 font-medium">Borrower</th>
                  <th className="px-3 py-3 font-medium">Dates</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {loans?.map((l) => (
                  <tr key={l._id}>
                    <td className="px-3 py-3 font-medium">{l.toolName}</td>
                    <td className="px-3 py-3">{l.ownerName}</td>
                    <td className="px-3 py-3">{l.borrowerName}</td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {formatRange(l.startDate, l.endDate)}
                    </td>
                    <td className="px-3 py-3">
                      <StatusText
                        status={l.status}
                        overdue={l.overdue}
                        onLoan={l.startDate <= today}
                      />
                    </td>
                  </tr>
                ))}
                {loans?.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-muted">
                      No loans yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
