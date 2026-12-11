"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { ToolForm } from "@/components/tool-form";
import { Empty, ErrorText, Loading, PageHeader } from "@/components/ui";
import { CATEGORY_LABELS, CONDITION_LABELS, errorMessage, formatDate } from "@/lib/format";

export default function MyListingsPage() {
  const tools = useQuery(api.tools.mine);
  const createTool = useMutation(api.tools.create);
  const updateTool = useMutation(api.tools.update);
  const removeTool = useMutation(api.tools.remove);

  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Id<"tools"> | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function remove(toolId: Id<"tools">, name: string) {
    if (!window.confirm(`Remove "${name}" from LendLoop?`)) return;
    setError(null);
    try {
      await removeTool({ toolId });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <>
      <PageHeader
        title="My listings"
        action={
          !adding && (
            <button className="btn-primary" onClick={() => setAdding(true)}>
              List a tool
            </button>
          )
        }
      />

      {adding && (
        <div className="card mb-4">
          <ToolForm
            submitLabel="List tool"
            onSubmit={createTool}
            onCancel={() => setAdding(false)}
          />
        </div>
      )}
      <ErrorText message={error} />

      {tools === undefined ? (
        <Loading />
      ) : tools.length === 0 ? (
        <Empty>You have not listed anything yet.</Empty>
      ) : (
        <ul className="space-y-3">
          {tools.map((tool) => (
            <li key={tool._id} className="card">
              {editing === tool._id ? (
                <ToolForm
                  initial={{
                    name: tool.name,
                    category: tool.category,
                    condition: tool.condition,
                    description: tool.description,
                  }}
                  submitLabel="Save changes"
                  onSubmit={(input) => updateTool({ toolId: tool._id, ...input })}
                  onCancel={() => setEditing(null)}
                />
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-medium">{tool.name}</h2>
                    <p className="text-xs text-stone-500">
                      {CATEGORY_LABELS[tool.category]} · {CONDITION_LABELS[tool.condition]} ·{" "}
                      {tool.availability.state === "available"
                        ? "Available"
                        : `On loan until ${formatDate(tool.availability.until)}`}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button className="btn-secondary" onClick={() => setEditing(tool._id)}>
                      Edit
                    </button>
                    <button className="btn-danger" onClick={() => remove(tool._id, tool.name)}>
                      Remove
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
