import Link from "next/link";

export function Logo({ href = "/", light = false }: { href?: string; light?: boolean }) {
  return (
    <Link
      href={href}
      aria-label="LendLoop home"
      className={`flex items-center gap-2 text-[19px] font-semibold tracking-[-0.03em] ${light ? "text-white" : "text-ink"}`}
    >
      <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
        <circle cx="9" cy="12" r="6" fill="none" stroke="currentColor" strokeWidth="2.4" />
        <circle
          cx="15"
          cy="12"
          r="6"
          fill="none"
          className={light ? "stroke-white/60" : "stroke-brand"}
          strokeWidth="2.4"
        />
      </svg>
      lendloop
    </Link>
  );
}
