import {
  CookingPot,
  Drill,
  Hammer,
  Package,
  Sprout,
  SprayCan,
  Tent,
  type LucideIcon,
} from "lucide-react";
import type { ToolCategory } from "../../convex/lib/validators";

const PLACEHOLDER: Record<ToolCategory, { icon: LucideIcon; bg: string; fg: string }> = {
  power_tools: { icon: Drill, bg: "bg-cat-power", fg: "text-[#8a5a32]" },
  hand_tools: { icon: Hammer, bg: "bg-cat-hand", fg: "text-[#776a45]" },
  garden: { icon: Sprout, bg: "bg-cat-garden", fg: "text-[#3e6b47]" },
  kitchen: { icon: CookingPot, bg: "bg-cat-kitchen", fg: "text-[#94503f]" },
  camping: { icon: Tent, bg: "bg-cat-camping", fg: "text-[#3f6580]" },
  cleaning: { icon: SprayCan, bg: "bg-cat-cleaning", fg: "text-[#62568a]" },
  other: { icon: Package, bg: "bg-cat-other", fg: "text-[#6f6b64]" },
};

/**
 * The tool's photo, or a flat colored panel for its category when there is none.
 * Sizes come from the parent (aspect ratio or fixed box).
 */
export function ToolImage({
  url,
  category,
  name,
  className = "",
  iconSize = "h-1/3 w-1/3",
  compact = false,
}: {
  url: string | null | undefined;
  category: ToolCategory;
  name: string;
  className?: string;
  iconSize?: string;
  /** Small thumbnails need a bigger, heavier icon to stay readable. */
  compact?: boolean;
}) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element -- Convex storage URLs are already sized and cached
    return <img src={url} alt={name} className={`object-cover ${className}`} loading="lazy" />;
  }
  const { icon: Icon, bg, fg } = PLACEHOLDER[category];
  return (
    <div
      className={`flex items-center justify-center ${bg} ${className}`}
      role="img"
      aria-label={name}
    >
      <Icon
        className={`${compact ? "h-1/2 w-1/2" : iconSize} ${fg} opacity-80`}
        strokeWidth={compact ? 1.4 : 1.1}
        aria-hidden
      />
    </div>
  );
}
