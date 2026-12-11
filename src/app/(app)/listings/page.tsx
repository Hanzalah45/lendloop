"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { api } from "../../../../convex/_generated/api";
import { Availability, Empty, PageTitle, RowsSkeleton } from "@/components/bits";
import { ToolFormModal, type ToolSave } from "@/components/tool-form-modal";
import { ToolImage } from "@/components/tool-image";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { CATEGORY_LABELS, CONDITION_LABELS, errorMessage, formatDate } from "@/lib/format";

type MyTool = FunctionReturnType<typeof api.tools.mine>[number];
type Editing = { mode: "create" } | { mode: "edit"; tool: MyTool } | null;

export default function MyListingsPage() {
  return (
    <Suspense>
      <Listings />
    </Suspense>
  );
}

function Listings() {
  const params = useSearchParams();
  const router = useRouter();
  const tools = useQuery(api.tools.mine);
  const createTool = useMutation(api.tools.create);
  const updateTool = useMutation(api.tools.update);
  const removeTool = useMutation(api.tools.remove);
  const confirm = useConfirm();
  const toast = useToast();
  const [editing, setEditing] = useState<Editing>(() =>
    params.get("new") ? { mode: "create" } : null,
  );

  function close() {
    setEditing(null);
    if (params.get("new")) router.replace("/listings");
  }

  async function save(input: ToolSave) {
    if (editing?.mode === "edit") {
      await updateTool({ toolId: editing.tool._id, ...input });
      toast(`Saved changes to ${input.name.trim()}.`);
    } else {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- nothing to remove on a new listing
      const { removeImage, ...fields } = input;
      await createTool(fields);
    }
  }

  async function remove(tool: MyTool) {
    const ok = await confirm({
      title: `Remove ${tool.name}?`,
      description: "It comes off the shelf, and any pending requests for it are declined.",
      confirmLabel: "Remove",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await removeTool({ toolId: tool._id });
      toast(`${tool.name} was removed.`);
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  }

  return (
    <>
      <PageTitle
        title="My listings"
        sub="Things you are happy to lend out."
        action={
          <Button variant="dark" onClick={() => setEditing({ mode: "create" })}>
            List a tool
          </Button>
        }
      />

      {tools === undefined ? (
        <RowsSkeleton />
      ) : tools.length === 0 ? (
        <Empty
          title="Nothing listed yet"
          text="A ladder, a pressure washer, a tent. Anything you can spare for a few days."
          action={
            <Button onClick={() => setEditing({ mode: "create" })}>List your first tool</Button>
          }
        />
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {tools.map((tool) => (
            <li key={tool._id} className="flex items-start gap-4 py-4 sm:items-center">
              <Link href={`/tools/${tool._id}`} className="shrink-0">
                <ToolImage
                  url={tool.imageUrl}
                  category={tool.category}
                  name={tool.name}
                  className="h-16 w-20 rounded-lg"
                  compact
                />
              </Link>
              <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-6">
                <div className="min-w-0 flex-1">
                  <Link href={`/tools/${tool._id}`} className="font-medium hover:underline">
                    {tool.name}
                  </Link>
                  <p className="text-sm text-muted">
                    {CATEGORY_LABELS[tool.category]} / {CONDITION_LABELS[tool.condition]}
                  </p>
                </div>
                <div className="text-sm sm:w-40">
                  <Availability
                    available={tool.availability.state === "available"}
                    until={
                      tool.availability.state === "on_loan"
                        ? formatDate(tool.availability.until)
                        : undefined
                    }
                  />
                </div>
                <div className="-ml-3 flex gap-1 sm:-mr-3 sm:ml-0">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setEditing({ mode: "edit", tool })}
                  >
                    Edit
                  </Button>
                  <Button size="sm" variant="danger-text" onClick={() => remove(tool)}>
                    Remove
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ToolFormModal
        open={editing !== null}
        initial={
          editing?.mode === "edit"
            ? {
                name: editing.tool.name,
                category: editing.tool.category,
                condition: editing.tool.condition,
                description: editing.tool.description,
                imageUrl: editing.tool.imageUrl,
              }
            : undefined
        }
        onClose={close}
        onSubmit={save}
      />
    </>
  );
}
