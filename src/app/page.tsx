"use client";

import { Show, SignInButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import Link from "next/link";
import { api } from "../../convex/_generated/api";
import { Logo } from "@/components/logo";
import { CATEGORY_LABELS } from "@/lib/format";

export default function HomePage() {
  const tools = useQuery(api.tools.listPublic);

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10">
      <header className="flex items-center justify-between">
        <Logo />
        <Show when="signed-in">
          <Link href="/tools" className="btn-primary">
            Open LendLoop
          </Link>
        </Show>
      </header>

      <section className="mt-14 text-center">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
          Borrow what you need.
          <br />
          <span className="text-brand-700">Lend what you don&apos;t.</span>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-stone-600">
          A drill you use twice a year should not sit in every garage on the street. List your
          tools, borrow your neighbors&apos;, and let LendLoop handle the reminders.
        </p>
        <div className="mt-6">
          <Show when="signed-out">
            <SignInButton mode="modal">
              <button className="btn-primary px-5 py-2 text-base">Sign in to lend or borrow</button>
            </SignInButton>
          </Show>
        </div>
      </section>

      <section className="mt-14" aria-labelledby="available-heading">
        <h2 id="available-heading" className="text-lg font-semibold">
          On the shelf right now
        </h2>
        {tools === undefined ? (
          <p className="mt-4 text-sm text-stone-500">Loading tools...</p>
        ) : tools.length === 0 ? (
          <p className="mt-4 text-sm text-stone-500">No tools listed yet. Be the first.</p>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tools.map((tool) => (
              <li key={tool._id} className="card flex items-center justify-between">
                <span className="font-medium">{tool.name}</span>
                <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs text-brand-700">
                  {CATEGORY_LABELS[tool.category]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
