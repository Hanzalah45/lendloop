"use client";

import { useQuery } from "convex/react";
import { Search } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { api } from "../../../../convex/_generated/api";
import { TOOL_CATEGORIES, type ToolCategory } from "../../../../convex/lib/validators";
import { Availability, Empty, GridSkeleton } from "@/components/bits";
import { ToolImage } from "@/components/tool-image";
import { Button } from "@/components/ui/button";
import { CATEGORY_LABELS, formatDate } from "@/lib/format";

export default function ToolsPage() {
  return (
    <Suspense>
      <Browse />
    </Suspense>
  );
}

function Browse() {
  const params = useSearchParams();
  // Everything is loaded once and filtered here: one neighborhood is small and the counts
  // stay right. The server still offers a category filter for when the list grows.
  const tools = useQuery(api.tools.list, {});
  const [category, setCategory] = useState<ToolCategory | "all">(() => {
    const c = params.get("category");
    return c && (TOOL_CATEGORIES as readonly string[]).includes(c) ? (c as ToolCategory) : "all";
  });
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [availableOnly, setAvailableOnly] = useState(false);

  const counts = useMemo(() => {
    const c: Partial<Record<ToolCategory, number>> = {};
    for (const t of tools ?? []) c[t.category] = (c[t.category] ?? 0) + 1;
    return c;
  }, [tools]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (tools ?? []).filter(
      (t) =>
        (category === "all" || t.category === category) &&
        (!availableOnly || t.availability.state === "available") &&
        (!q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)),
    );
  }, [tools, category, search, availableOnly]);

  const clear = () => {
    setCategory("all");
    setSearch("");
    setAvailableOnly(false);
  };

  return (
    <div className="grid gap-10 md:grid-cols-[220px_1fr]">
      <aside className="min-w-0 space-y-5 md:sticky md:top-32 md:space-y-7 md:self-start">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tools"
            aria-label="Search tools"
            className="control pl-9"
          />
        </div>

        {/* Phones: one swipeable row of categories instead of a tall list. */}
        <div
          className="-mx-5 flex gap-2 overflow-x-auto px-5 md:hidden"
          role="group"
          aria-label="Category"
        >
          {(["all", ...TOOL_CATEGORIES] as const).map((c) => {
            const active = category === c;
            return (
              <button
                key={c}
                onClick={() => setCategory(c)}
                aria-pressed={active}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm ${
                  active ? "border-ink bg-ink text-white" : "border-line"
                }`}
              >
                {c === "all" ? "All" : CATEGORY_LABELS[c]}
              </button>
            );
          })}
        </div>

        <fieldset className="hidden md:block">
          <legend className="mb-2 text-sm font-semibold">Category</legend>
          <ul className="space-y-0.5">
            {(["all", ...TOOL_CATEGORIES] as const).map((c) => {
              const count = c === "all" ? (tools?.length ?? 0) : (counts[c] ?? 0);
              const active = category === c;
              return (
                <li key={c}>
                  <button
                    onClick={() => setCategory(c)}
                    aria-pressed={active}
                    className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left transition ${
                      active ? "bg-soft font-medium" : "text-muted hover:text-ink"
                    }`}
                  >
                    {c === "all" ? "All tools" : CATEGORY_LABELS[c]}
                    <span className="text-sm text-muted tabular-nums">{count}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </fieldset>

        <label className="flex cursor-pointer items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={availableOnly}
            onChange={(e) => setAvailableOnly(e.target.checked)}
            className="h-4 w-4 accent-[var(--color-brand)]"
          />
          Available now only
        </label>
      </aside>

      <section aria-label="Tools" className="min-w-0">
        <div className="mb-6 flex items-baseline justify-between">
          <h1 className="text-[28px] font-semibold">
            {category === "all" ? "All tools" : CATEGORY_LABELS[category]}
          </h1>
          {tools && <p className="text-sm text-muted">{visible.length} shown</p>}
        </div>

        {tools === undefined ? (
          <GridSkeleton />
        ) : visible.length === 0 ? (
          <Empty
            title={tools.length === 0 ? "Nothing listed yet" : "No tools match"}
            text={
              tools.length === 0
                ? "Be the first to put something on the shelf."
                : "Try another category or clear the search."
            }
            action={
              tools.length === 0 ? (
                <Link href="/listings?new=1">
                  <Button>List a tool</Button>
                </Link>
              ) : (
                <Button variant="secondary" onClick={clear}>
                  Clear filters
                </Button>
              )
            }
          />
        ) : (
          <ul className="grid grid-cols-2 gap-x-5 gap-y-9 md:grid-cols-3">
            {visible.map((tool) => (
              <li key={tool._id}>
                <Link href={`/tools/${tool._id}`} className="group block">
                  <div className="overflow-hidden rounded-xl">
                    <ToolImage
                      url={tool.imageUrl}
                      category={tool.category}
                      name={tool.name}
                      className="aspect-[4/3] w-full transition duration-300 group-hover:scale-[1.03]"
                    />
                  </div>
                  <h2 className="mt-3 truncate font-medium group-hover:underline">{tool.name}</h2>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted">
                    <span>{tool.isMine ? "Your listing" : tool.ownerName}</span>
                    <span aria-hidden>/</span>
                    <Availability
                      available={tool.availability.state === "available"}
                      until={
                        tool.availability.state === "on_loan"
                          ? formatDate(tool.availability.until)
                          : undefined
                      }
                    />
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
