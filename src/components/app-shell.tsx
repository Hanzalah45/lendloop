"use client";

import { UserButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, type ReactNode } from "react";
import { api } from "../../convex/_generated/api";
import { RowsSkeleton } from "./bits";
import { Logo } from "./logo";

type Viewer = NonNullable<FunctionReturnType<typeof api.users.me>>;

const ViewerContext = createContext<Viewer | null>(null);

export function useViewer(): Viewer {
  const viewer = useContext(ViewerContext);
  if (!viewer) throw new Error("useViewer must be used inside <AppShell>");
  return viewer;
}

function Count({ value, urgent }: { value: number; urgent?: boolean }) {
  if (!value) return null;
  return (
    <span
      className={`ml-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-semibold text-white ${
        urgent ? "bg-red-600" : "bg-ink"
      }`}
    >
      {value}
    </span>
  );
}

function Nav({ viewer }: { viewer: Viewer }) {
  const pathname = usePathname();
  const incoming = useQuery(api.loans.incoming);
  const mine = useQuery(api.loans.myRequests);
  const waiting = incoming?.filter((l) => l.status === "requested").length ?? 0;
  const overdue = mine?.filter((l) => l.overdue).length ?? 0;

  const links = [
    { href: "/tools", label: "All tools", short: "Tools" },
    { href: "/listings", label: "My listings", short: "Listings" },
    {
      href: "/requests",
      label: "My requests",
      short: "Requests",
      count: <Count value={overdue} urgent />,
    },
    {
      href: "/incoming",
      label: "Incoming requests",
      short: "Incoming",
      count: <Count value={waiting} />,
    },
    ...(viewer.role === "admin" ? [{ href: "/admin", label: "Admin", short: "Admin" }] : []),
  ];

  return (
    <nav className="-mx-5 flex gap-5 overflow-x-auto px-5 sm:gap-6" aria-label="Main">
      {links.map((link) => {
        const active = pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center border-b-2 py-3.5 whitespace-nowrap transition ${
              active ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            <span className="sm:hidden">{link.short}</span>
            <span className="hidden sm:inline">{link.label}</span>
            {link.count}
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const viewer = useQuery(api.users.me);

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-5 pt-3">
          <Logo href="/tools" />
          <div className="flex items-center gap-3">
            <Link
              href="/listings?new=1"
              className="hidden h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-sm font-medium transition hover:border-ink/40 sm:inline-flex"
            >
              <Plus className="h-4 w-4" aria-hidden />
              List a tool
            </Link>
            <Link
              href="/listings?new=1"
              aria-label="List a tool"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line transition hover:border-ink/40 sm:hidden"
            >
              <Plus className="h-4 w-4" aria-hidden />
            </Link>
            <UserButton />
          </div>
        </div>
        <div className="mx-auto max-w-6xl px-5">{viewer && <Nav viewer={viewer} />}</div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10">
        {viewer ? (
          <ViewerContext.Provider value={viewer}>{children}</ViewerContext.Provider>
        ) : (
          // `me` is empty until Convex has the Clerk token (and, on first sign-in, until the
          // profile sync finishes). A quiet skeleton reads better than a message on every load.
          <RowsSkeleton />
        )}
      </main>
    </div>
  );
}
