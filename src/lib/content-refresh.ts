import type { BlogRecord, ContentKind } from "@/lib/types";

export const CONTENT_KINDS = ["new", "refresh"] as const satisfies readonly ContentKind[];

export const CONTENT_KIND_LABELS: Record<ContentKind, string> = {
  new: "New",
  refresh: "Refresh",
};

type OriginalBlog = Pick<BlogRecord, "id" | "site" | "overall_status" | "live_url"> & {
  kind?: ContentKind | null;
};

/**
 * Checks that a blog can be refreshed and returns the fields a refresh record
 * copies from it. Returns an error string when the link is not allowed.
 */
export function resolveRefreshOf(
  original: OriginalBlog | null | undefined,
  site?: string
):
  | { error: string }
  | { fields: { kind: "refresh"; refresh_of_blog_id: string; live_url: string | null } } {
  if (!original) return { error: "The blog to refresh was not found." };
  if ((original.kind ?? "new") === "refresh") {
    return { error: "Pick the original article, not another refresh." };
  }
  if (original.overall_status !== "published") {
    return { error: "Only a published blog can be refreshed." };
  }
  if (site && site !== original.site) {
    return { error: "A refresh must use the same site as the original blog." };
  }
  return {
    fields: {
      kind: "refresh",
      refresh_of_blog_id: original.id,
      // The refresh keeps the original URL, so its publish step passes the live-link check.
      live_url: original.live_url,
    },
  };
}
