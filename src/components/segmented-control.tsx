"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

import { MOTION_DURATION, MOTION_EASING, prefersReducedMotion } from "@/lib/motion";
import { SEGMENTED_CONTROL_CLASS } from "@/lib/segmented-control";
import { cn } from "@/lib/utils";

/**
 * Single-choice segmented control. When the active item changes, its pill
 * glides from the previous item: the leading edge arrives first and the
 * trailing edge catches up. Items must use `segmentedControlItemClass`, which
 * draws the pill as the active item's `::before`.
 */
export function SegmentedControl({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const previousRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const active = rootRef.current?.querySelector<HTMLElement>(".segment-active") ?? null;
    const previous = previousRef.current;
    previousRef.current = active;
    if (!active || !previous?.isConnected || previous === active || prefersReducedMotion()) {
      return;
    }
    const from = previous.getBoundingClientRect();
    const to = active.getBoundingClientRect();
    const movesRight = to.left > from.left;
    const glide = (edge: "left" | "right", offset: number, isLeading: boolean) =>
      active.animate([{ [edge]: `${offset}px` }, { [edge]: "0px" }], {
        duration: isLeading ? MOTION_DURATION.base : MOTION_DURATION.pulse,
        easing: MOTION_EASING.out,
        pseudoElement: "::before",
      });
    glide("left", from.left - to.left, !movesRight);
    glide("right", to.right - from.right, movesRight);
  });

  return (
    <div ref={rootRef} className={cn(SEGMENTED_CONTROL_CLASS, className)}>
      {children}
    </div>
  );
}
