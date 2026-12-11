import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 text-lg font-bold">
      <span
        aria-hidden
        className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-white"
      >
        L
      </span>
      LendLoop
    </Link>
  );
}
