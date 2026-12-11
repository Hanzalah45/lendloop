"use client";

import { useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../../../convex/_generated/api";
import { TOOL_CATEGORIES, type ToolCategory } from "../../../../convex/lib/validators";
import { BorrowForm } from "@/components/borrow-form";
import { Empty, Loading, PageHeader } from "@/components/ui";
import { CATEGORY_LABELS, CONDITION_LABELS, formatDate } from "@/lib/format";

export default function ToolsPage() {
  const [category, setCategory] = useState<ToolCategory | "">("");
  const tools = useQuery(api.tools.list, category ? { category } : {});
  const [openFor, setOpenFor] = useState<string | null>(null);

  return (
    <>
      <PageHeader
        title="All tools"
        action={
          <label className="flex items-center gap-2 text-sm">
            <span className="text-stone-600">Category</span>
            <select
              className="input w-auto"
              value={category}
              onChange={(e) => setCategory(e.target.value as ToolCategory | "")}
            >
              <option value="">All</option>
              {TOOL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </label>
        }
      />

      {tools === undefined ? (
        <Loading />
      ) : tools.length === 0 ? (
        <Empty>No tools in this category yet.</Empty>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {tools.map((tool) => {
            const available = tool.availability.state === "available";
            return (
              <li key={tool._id} className="card">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-medium">{tool.name}</h2>
                    <p className="text-xs text-stone-500">
                      {CATEGORY_LABELS[tool.category]} / {CONDITION_LABELS[tool.condition]} / lent
                      by {tool.ownerName}
                      {tool.ownerTrusted && (
                        <span className="ml-1 rounded bg-brand-50 px-1 text-brand-700">
                          Trusted Lender
                        </span>
                      )}
                    </p>
                  </div>
                  <span
                    className={`whitespace-nowrap text-xs font-medium ${
                      available ? "text-brand-700" : "text-amber-700"
                    }`}
                  >
                    {tool.availability.state === "available"
                      ? "Available"
                      : `On loan until ${formatDate(tool.availability.until)}`}
                  </span>
                </div>
                {tool.description && (
                  <p className="mt-2 text-sm text-stone-700">{tool.description}</p>
                )}
                <div className="mt-3">
                  {tool.isMine ? (
                    <p className="text-xs text-stone-500">This is your listing.</p>
                  ) : openFor === tool._id ? (
                    <BorrowForm toolId={tool._id} onDone={() => setOpenFor(null)} />
                  ) : (
                    <button className="btn-secondary" onClick={() => setOpenFor(tool._id)}>
                      Request to borrow
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
