import { useEffect, type RefObject } from "react";

import { MOTION_DURATION, MOTION_EASING, prefersReducedMotion } from "@/lib/motion";

function hasSkeleton(node: Node) {
  return (
    node instanceof Element &&
    (node.matches(".skeleton") || node.querySelector(".skeleton") !== null)
  );
}

/**
 * Fades content in when it replaces a `.skeleton` placeholder anywhere inside
 * `rootRef`. Content that renders straight from cache never had a skeleton, so
 * it does not fade. Mutation callbacks run before paint, so nothing flashes.
 */
export function useSkeletonHandoff(rootRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!rootRef.current) {
      return;
    }
    const observer = new MutationObserver((records) => {
      const swapped = new Set<Node>();
      for (const record of records) {
        if (Array.from(record.removedNodes).some(hasSkeleton)) {
          swapped.add(record.target);
        }
      }
      if (swapped.size === 0 || prefersReducedMotion()) {
        return;
      }
      for (const record of records) {
        if (!swapped.has(record.target)) {
          continue;
        }
        record.addedNodes.forEach((node) => {
          if (node instanceof HTMLElement && node.isConnected && !hasSkeleton(node)) {
            node.animate([{ opacity: 0 }, { opacity: 1 }], {
              duration: MOTION_DURATION.base,
              easing: MOTION_EASING.out,
            });
          }
        });
      }
    });
    observer.observe(rootRef.current, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [rootRef]);
}
