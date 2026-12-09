import type { PostgrestError } from "@supabase/supabase-js";

import type { BlogRecord } from "@/lib/types";

export const BLOG_SELECT_WITH_DATES =
  "id,title,site,writer_id,publisher_id,writer_status,publisher_status,overall_status,google_doc_url,live_url,scheduled_publish_date,display_published_date,actual_published_at,published_at,target_publish_date,status_updated_at,is_archived,created_by,created_at,updated_at";

export const BLOG_SELECT_LEGACY =
  "id,title,site,writer_id,publisher_id,writer_status,publisher_status,overall_status,google_doc_url,live_url,target_publish_date,status_updated_at,is_archived,created_by,created_at,updated_at";

export const BLOG_SELECT_WITH_DATES_WITH_RELATIONS =
  "id,title,slug,site,writer_id,publisher_id,writer_status,publisher_status,overall_status,google_doc_url,live_url,scheduled_publish_date,display_published_date,actual_published_at,published_at,target_publish_date,status_updated_at,is_archived,created_by,created_at,updated_at,writer:writer_id(id,full_name,email),publisher:publisher_id(id,full_name,email)";

export const BLOG_SELECT_LEGACY_WITH_RELATIONS =
  "id,title,slug,site,writer_id,publisher_id,writer_status,publisher_status,overall_status,google_doc_url,live_url,target_publish_date,status_updated_at,is_archived,created_by,created_at,updated_at,writer:writer_id(id,full_name,email),publisher:publisher_id(id,full_name,email)";

export function isMissingBlogDateColumnsError(
  error: Pick<PostgrestError, "code" | "message" | "details" | "hint"> | null | undefined
) {
  if (!error) {
    return false;
  }
  const code = (error.code ?? "").toUpperCase();

  const text = `${error.message ?? ""} ${error.details ?? ""} ${error.hint ?? ""}`.toLowerCase();
  const referencesDateColumn =
    text.includes("scheduled_publish_date") ||
    text.includes("display_published_date") ||
    text.includes("actual_published_at") ||
    text.includes("published_at") ||
    // Refresh columns: fall back to the legacy select until that migration runs.
    text.includes("blogs.kind") ||
    text.includes("refresh_of_blog_id") ||
    text.includes("last_updated_at");
  const isMissingColumnSignal =
    code === "42703" ||
    code === "PGRST204" ||
    text.includes("schema cache") ||
    text.includes("could not find");
  return (
    referencesDateColumn &&
    isMissingColumnSignal
  );
}

export function isMissingBlogCommentsTableError(
  error: Pick<PostgrestError, "code" | "message" | "details" | "hint"> | null | undefined
) {
  if (!error) {
    return false;
  }
  const code = (error.code ?? "").toUpperCase();
  const text = `${error.message ?? ""} ${error.details ?? ""} ${error.hint ?? ""}`.toLowerCase();
  const referencesCommentsTable =
    text.includes("blog_comments") || text.includes("public.blog_comments");
  const isMissingTableSignal =
    code === "42P01" ||
    code === "PGRST205" ||
    text.includes("schema cache") ||
    text.includes("could not find") ||
    text.includes("does not exist");
  return referencesCommentsTable && isMissingTableSignal;
}

type LooseBlogRow = Partial<BlogRecord> & Record<string, unknown>;

export function normalizeBlogRow<T extends LooseBlogRow>(row: T): BlogRecord & T {
  const targetPublishDate =
    typeof row.target_publish_date === "string" ? row.target_publish_date : null;
  const scheduledPublishDate =
    typeof row.scheduled_publish_date === "string"
      ? row.scheduled_publish_date
      : targetPublishDate;
  const displayPublishedDate =
    typeof row.display_published_date === "string"
      ? row.display_published_date
      : scheduledPublishDate;
  const actualPublishedAt =
    typeof row.actual_published_at === "string"
      ? row.actual_published_at
      : typeof row.published_at === "string"
        ? row.published_at
        : null;
  const publishedAt =
    typeof row.published_at === "string" ? row.published_at : actualPublishedAt;

  return {
    ...row,
    target_publish_date: targetPublishDate,
    scheduled_publish_date: scheduledPublishDate,
    display_published_date: displayPublishedDate,
    actual_published_at: actualPublishedAt,
    published_at: publishedAt,
  } as BlogRecord & T;
}

export function normalizeBlogRows(rows: LooseBlogRow[]) {
  return rows.map((row) => normalizeBlogRow(row));
}

export function getBlogPublishDate(
  blog: Pick<
    BlogRecord,
    | "scheduled_publish_date"
    | "display_published_date"
    | "target_publish_date"
    | "actual_published_at"
    | "published_at"
  >
) {
  return (
    blog.display_published_date ??
    blog.scheduled_publish_date ??
    blog.target_publish_date ??
    blog.actual_published_at?.slice(0, 10) ??
    blog.published_at?.slice(0, 10) ??
    null
  );
}

// When a blog actually went live. The dashboard's "Published Last 7 Days" tile
// and its click-through rows both use this, so the two always agree.
export function getBlogActualPublishTimestamp(
  blog: Pick<BlogRecord, "actual_published_at" | "published_at">
) {
  return blog.actual_published_at ?? blog.published_at ?? null;
}

export function getBlogScheduledDate(
  blog: Pick<BlogRecord, "scheduled_publish_date" | "target_publish_date">
) {
  return blog.scheduled_publish_date ?? blog.target_publish_date ?? null;
}
