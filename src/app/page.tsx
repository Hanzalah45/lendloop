"use client";

import { Show, SignInButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { ArrowRight, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api } from "../../convex/_generated/api";
import { TOOL_CATEGORIES } from "../../convex/lib/validators";
import { Logo } from "@/components/logo";
import { ToolImage } from "@/components/tool-image";
import { Button } from "@/components/ui/button";
import { CATEGORY_LABELS } from "@/lib/format";

const STEPS = [
  [
    "List what you can spare",
    "The drill you use twice a year, the tent from last summer. It takes a minute.",
  ],
  [
    "Ask for the days you need",
    "Pick dates. The owner approves or declines, and you both get a message.",
  ],
  ["Bring it back", "If something runs late, a friendly reminder goes out so nobody has to chase."],
];

function AuthButton() {
  return (
    <>
      <Show when="signed-out">
        <SignInButton mode="modal">
          <Button variant="secondary" size="sm">
            Sign in to lend or borrow
          </Button>
        </SignInButton>
      </Show>
      <Show when="signed-in">
        <Link href="/tools">
          <Button variant="secondary" size="sm">
            Open LendLoop
          </Button>
        </Link>
      </Show>
    </>
  );
}

const SEE_ALL =
  "inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-ink hover:underline underline-offset-4";

/** "See all tools" goes to the board, or asks a signed-out visitor to sign in first. */
function SeeAllLink() {
  const label = (
    <>
      See all tools <ArrowRight className="h-4 w-4" aria-hidden />
    </>
  );
  return (
    <>
      <Show when="signed-out">
        <SignInButton mode="modal">
          <button className={SEE_ALL}>{label}</button>
        </SignInButton>
      </Show>
      <Show when="signed-in">
        <Link href="/tools" className={SEE_ALL}>
          {label}
        </Link>
      </Show>
    </>
  );
}

export default function HomePage() {
  const tools = useQuery(api.tools.listPublic);
  const router = useRouter();
  const [q, setQ] = useState("");

  // Searching sends people to the board. Signed-out visitors are asked to sign in first.
  function search(e: FormEvent) {
    e.preventDefault();
    router.push(`/tools${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`);
  }

  return (
    <div className="flex min-h-full flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <AuthButton />
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-5">
          <div className="rounded-3xl bg-brand px-6 py-16 text-white sm:px-14 sm:py-24">
            <h1 className="max-w-3xl text-5xl leading-[1.02] font-semibold tracking-[-0.035em] sm:text-[68px]">
              Borrow what you need. Lend what sits idle.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-pretty text-white/80">
              The tools on your street, shared between neighbors instead of bought twice.
            </p>
            <form
              onSubmit={search}
              className="mt-10 flex max-w-xl items-center gap-2 rounded-full bg-white p-1.5 pl-5"
            >
              <Search className="h-5 w-5 shrink-0 text-muted" aria-hidden />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="What do you need?"
                aria-label="Search tools"
                className="h-11 min-w-0 flex-1 bg-transparent text-[16px] text-ink placeholder:text-muted focus:outline-none"
              />
              <Button type="submit" variant="dark" className="rounded-full!">
                Search
              </Button>
            </form>
            <ul className="mt-6 flex flex-wrap gap-2" aria-label="Categories">
              {TOOL_CATEGORIES.filter((c) => c !== "other").map((c) => (
                <li key={c}>
                  <Link
                    href={`/tools?category=${c}`}
                    // Signed-out visitors are sent to sign in, so prefetching only adds redirect noise.
                    prefetch={false}
                    className="inline-block rounded-full border border-white/35 px-3.5 py-1.5 text-sm text-white transition hover:bg-white/10"
                  >
                    {CATEGORY_LABELS[c]}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-16" aria-labelledby="shelf">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="shelf" className="text-2xl font-semibold">
              Recently listed
            </h2>
            <SeeAllLink />
          </div>

          {tools === undefined ? (
            <div className="mt-6 grid grid-cols-2 gap-x-5 gap-y-8 md:grid-cols-4">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="aspect-[4/3] animate-pulse rounded-xl bg-soft" />
              ))}
            </div>
          ) : tools.length === 0 ? (
            <p className="mt-6 rounded-2xl border border-dashed border-line px-6 py-12 text-center text-muted">
              The shelf is empty for now. Sign in and be the first to list something.
            </p>
          ) : (
            <ul className="mt-6 grid grid-cols-2 gap-x-5 gap-y-8 md:grid-cols-4">
              {tools.slice(0, 4).map((tool) => (
                <li key={tool._id}>
                  <ToolImage
                    category={tool.category}
                    name={tool.name}
                    url={null}
                    className="aspect-[4/3] w-full rounded-xl"
                  />
                  <p className="mt-3 truncate font-medium">{tool.name}</p>
                  <p className="text-sm text-muted">{CATEGORY_LABELS[tool.category]}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="border-t border-line">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-[1fr_2fr]">
            <h2 className="text-2xl font-semibold">How it works</h2>
            <ol className="grid gap-8 sm:grid-cols-3">
              {STEPS.map(([title, text], i) => (
                <li key={title}>
                  <span className="text-sm font-medium text-muted tabular-nums">0{i + 1}</span>
                  <h3 className="mt-2 font-semibold">{title}</h3>
                  <p className="mt-1 text-muted">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-8 text-sm text-muted">
          <Logo />
          <p>Fewer things bought, more things used.</p>
        </div>
      </footer>
    </div>
  );
}
