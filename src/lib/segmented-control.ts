import { cn } from "@/lib/utils";

export const SEGMENTED_CONTROL_CLASS =
  "isolate inline-flex items-center rounded-md border border-[color:var(--sh-gray-200)] bg-blurple-50 p-0.5";

export function segmentedControlItemClass({
  isActive,
  className,
}: {
  isActive: boolean;
  className?: string;
}) {
  return cn(
    "relative rounded px-3 py-1.5 text-sm font-medium transition-colors",
    isActive
      ? // The pill is the `::before`, so <SegmentedControl> can glide it.
        "segment-active text-ink before:absolute before:inset-0 before:-z-10 before:rounded before:bg-white before:shadow-brand-xs before:content-['']"
      : "text-navy-500 hover:bg-white/80 hover:text-ink",
    className
  );
}
