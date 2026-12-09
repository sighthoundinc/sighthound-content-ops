import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import {
  BLOG_SELECT_WITH_DATES_WITH_RELATIONS,
  normalizeBlogRow,
} from "@/lib/blog-schema";
import { withApiContract } from "@/lib/api-contract";
import { isMcpToolCall } from "@/lib/mcp/actor-context";
import {
  canTransitionPublisherStatus,
  canTransitionWriterStatus,
} from "@/lib/permissions";
import { authenticateRequest, hasPermission } from "@/lib/server-permissions";
import { emitWorkflowSlackEvent, refreshSlackCard } from "@/lib/server-slack-emitter";
import type { BlogRecord, PublisherStageStatus, WriterStageStatus } from "@/lib/types";

const WRITER_STAGE_STATUSES = [
  "not_started",
  "in_progress",
  "pending_review",
  "needs_revision",
  "completed",
] as const;
const PUBLISHER_STAGE_STATUSES = [
  "not_started",
  "in_progress",
  "pending_review",
  "publisher_approved",
  "completed",
] as const;

const transitionPayloadSchema = z
  .object({
    title: z.string().trim().min(1).optional(),
    site: z.enum(["sighthound.com", "redactor.com"]).optional(),
    writer_id: z.string().uuid().nullable().optional(),
    publisher_id: z.string().uuid().nullable().optional(),
    writer_status: z.enum(WRITER_STAGE_STATUSES).optional(),
    publisher_status: z.enum(PUBLISHER_STAGE_STATUSES).optional(),
    google_doc_url: z.string().url().nullable().optional(),
    live_url: z.string().url().nullable().optional(),
    scheduled_publish_date: z.string().date().nullable().optional(),
    display_published_date: z.string().date().nullable().optional(),
    target_publish_date: z.string().date().nullable().optional(),
    actual_published_at: z.string().nullable().optional(),
    is_archived: z.boolean().optional(),
    // false: skip this blog's Slack posts (bulk edits send one summary instead).
    notify: z.boolean().optional(),
    // The updated_at the caller last saw; a newer row is refused (409) so a
    // stale screen cannot overwrite someone else's change.
    expected_updated_at: z.string().optional(),
  })
  .strict();

function hasAnyUpdate(payload: z.infer<typeof transitionPayloadSchema>) {
  return (
    payload.title !== undefined ||
    payload.site !== undefined ||
    payload.writer_id !== undefined ||
    payload.publisher_id !== undefined ||
    payload.writer_status !== undefined ||
    payload.publisher_status !== undefined ||
    payload.google_doc_url !== undefined ||
    payload.live_url !== undefined ||
    payload.scheduled_publish_date !== undefined ||
    payload.display_published_date !== undefined ||
    payload.target_publish_date !== undefined ||
    payload.actual_published_at !== undefined ||
    payload.is_archived !== undefined
  );
}

export const POST = withApiContract(async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateRequest(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await params;
  const rawPayload = (await request.json().catch(() => ({}))) as unknown;
  const parsedPayload = transitionPayloadSchema.safeParse(rawPayload);
  if (!parsedPayload.success) {
    return NextResponse.json(
      {
        error:
          parsedPayload.error.issues[0]?.message ?? "Invalid blog transition payload",
      },
      { status: 400 }
    );
  }
  const payload = parsedPayload.data;
  if (!hasAnyUpdate(payload)) {
    return NextResponse.json(
      { error: "At least one updatable field is required" },
      { status: 400 }
    );
  }

  const { data: blogRow, error: blogFetchError } = await auth.context.adminClient
    .from("blogs")
    .select(BLOG_SELECT_WITH_DATES_WITH_RELATIONS)
    .eq("id", id)
    .maybeSingle();
  if (blogFetchError) {
    return NextResponse.json(
      { error: "Failed to load blog. Please try again." },
      { status: 500 }
    );
  }
  if (!blogRow) {
    return NextResponse.json({ error: "Blog not found" }, { status: 404 });
  }

  const blog = normalizeBlogRow(blogRow as Record<string, unknown>) as BlogRecord;
  if (
    payload.expected_updated_at !== undefined &&
    Date.parse(payload.expected_updated_at) !== Date.parse(blog.updated_at)
  ) {
    return NextResponse.json(
      { error: "This blog changed since you loaded it. Refresh and try again." },
      { status: 409 }
    );
  }
  const has = (permissionKey: Parameters<typeof hasPermission>[1]) =>
    hasPermission(auth.context, permissionKey);

  const requestedWriterAssignmentChange =
    payload.writer_id !== undefined && payload.writer_id !== blog.writer_id;
  const requestedPublisherAssignmentChange =
    payload.publisher_id !== undefined && payload.publisher_id !== blog.publisher_id;
  const requestedMetadataChange =
    (payload.title !== undefined && payload.title !== blog.title) ||
    (payload.site !== undefined && payload.site !== blog.site);
  const requestedGoogleDocChange =
    payload.google_doc_url !== undefined && payload.google_doc_url !== blog.google_doc_url;
  const requestedLiveUrlChange =
    payload.live_url !== undefined && payload.live_url !== blog.live_url;
  const requestedScheduledDateChange =
    payload.scheduled_publish_date !== undefined ||
    payload.target_publish_date !== undefined;
  const requestedDisplayDateChange = payload.display_published_date !== undefined;
  const requestedActualPublishedAtChange =
    payload.actual_published_at !== undefined &&
    payload.actual_published_at !== blog.actual_published_at;
  const requestedArchiveChange =
    payload.is_archived !== undefined && payload.is_archived !== blog.is_archived;
  const isWorkflowOwner =
    blog.writer_id === auth.context.userId || blog.publisher_id === auth.context.userId;

  if (requestedMetadataChange && !has("edit_blog_metadata") && !has("edit_blog_title")) {
    return NextResponse.json(
      { error: "Permission denied for blog metadata changes" },
      { status: 403 }
    );
  }

  if (requestedWriterAssignmentChange && !has("change_writer_assignment")) {
    return NextResponse.json(
      { error: "Permission denied for writer assignment changes" },
      { status: 403 }
    );
  }
  if (requestedPublisherAssignmentChange && !has("change_publisher_assignment")) {
    return NextResponse.json(
      { error: "Permission denied for publisher assignment changes" },
      { status: 403 }
    );
  }
  if (
    payload.writer_status !== undefined &&
    !canTransitionWriterStatus(blog.writer_status, payload.writer_status, has, {
      userId: auth.context.userId,
      // Reviews are judged against the stored owner, so reassigning in the
      // same request cannot turn your own work into someone else's.
      ownerId:
        blog.writer_status === "pending_review" || payload.writer_id === undefined
          ? blog.writer_id
          : payload.writer_id,
    })
  ) {
    return NextResponse.json(
      { error: "Permission denied for writer status transition" },
      { status: 403 }
    );
  }
  if (
    payload.publisher_status !== undefined &&
    !canTransitionPublisherStatus(blog.publisher_status, payload.publisher_status, has, {
      userId: auth.context.userId,
      ownerId:
        blog.publisher_status === "pending_review" || payload.publisher_id === undefined
          ? blog.publisher_id
          : payload.publisher_id,
    })
  ) {
    return NextResponse.json(
      { error: "Permission denied for publisher status transition" },
      { status: 403 }
    );
  }
  if (
    requestedGoogleDocChange &&
    !has("edit_google_doc_link") &&
    !isWorkflowOwner
  ) {
    return NextResponse.json(
      { error: "Permission denied for Google Doc URL changes" },
      { status: 403 }
    );
  }
  if (requestedLiveUrlChange && !has("edit_live_url") && !isWorkflowOwner) {
    return NextResponse.json(
      { error: "Permission denied for Live URL changes" },
      { status: 403 }
    );
  }
  // A date-only change (calendar drag) may also use the calendar permission.
  const DATE_ONLY_KEYS = new Set([
    "scheduled_publish_date",
    "target_publish_date",
    "notify",
    "expected_updated_at",
  ]);
  const isDateOnlyRequest = Object.keys(payload).every((key) => DATE_ONLY_KEYS.has(key));
  if (
    requestedScheduledDateChange &&
    !has("edit_scheduled_publish_date") &&
    !(isDateOnlyRequest && has("calendar_drag_reschedule")) &&
    !isWorkflowOwner
  ) {
    return NextResponse.json(
      { error: "Permission denied for scheduled publish date changes" },
      { status: 403 }
    );
  }
  if (
    requestedDisplayDateChange &&
    !has("edit_display_publish_date") &&
    !isWorkflowOwner
  ) {
    return NextResponse.json(
      { error: "Permission denied for display publish date changes" },
      { status: 403 }
    );
  }
  if (requestedActualPublishedAtChange && !has("edit_actual_publish_timestamp")) {
    return NextResponse.json(
      { error: "Permission denied for actual publish timestamp changes" },
      { status: 403 }
    );
  }
  if (
    requestedArchiveChange &&
    !has("archive_blog") &&
    !has("restore_archived_blog")
  ) {
    return NextResponse.json(
      { error: "Permission denied for archive state changes" },
      { status: 403 }
    );
  }

  const nextWriterId = payload.writer_id !== undefined ? payload.writer_id : blog.writer_id;
  const nextPublisherId =
    payload.publisher_id !== undefined ? payload.publisher_id : blog.publisher_id;
  const nextWriterStatus: WriterStageStatus =
    payload.writer_status !== undefined ? payload.writer_status : blog.writer_status;
  const writerJustCompleted =
    payload.writer_status === "completed" && blog.writer_status !== "completed";
  const shouldAutoJogPublisher =
    payload.publisher_status === undefined &&
    blog.publisher_status === "not_started" &&
    nextWriterStatus === "completed" &&
    nextPublisherId !== null &&
    (writerJustCompleted || requestedPublisherAssignmentChange);
  const nextPublisherStatus: PublisherStageStatus =
    payload.publisher_status !== undefined
      ? payload.publisher_status
      : shouldAutoJogPublisher
        ? "in_progress"
        : blog.publisher_status;

  if (nextWriterStatus !== "not_started" && !nextWriterId) {
    return NextResponse.json(
      { error: "Assign a writer before changing writer status" },
      { status: 400 }
    );
  }
  if (nextPublisherStatus !== "not_started" && !nextPublisherId) {
    return NextResponse.json(
      { error: "Assign a publisher before changing publisher status" },
      { status: 400 }
    );
  }
  // The database resets publishing to not_started while writing is open;
  // refuse here so the caller is not told a no-op succeeded.
  if (
    payload.publisher_status !== undefined &&
    payload.publisher_status !== blog.publisher_status &&
    payload.publisher_status !== "not_started" &&
    payload.publisher_status !== "completed" &&
    nextWriterStatus !== "completed"
  ) {
    return NextResponse.json(
      { error: "Writing must be completed before publishing can start" },
      { status: 400 }
    );
  }
  // Completing writing needs the Google Doc link, as the blog page requires.
  // The Claude connector is exempt: its drafts may live outside a Google Doc.
  const nextGoogleDocUrl =
    payload.google_doc_url !== undefined ? payload.google_doc_url : blog.google_doc_url;
  if (
    writerJustCompleted &&
    !nextGoogleDocUrl?.trim() &&
    !isMcpToolCall()
  ) {
    return NextResponse.json(
      { error: "Add the Google Doc link before completing writing." },
      { status: 400 }
    );
  }
  // The database also refuses this; say why instead of failing with a 500.
  const nextLiveUrl = payload.live_url !== undefined ? payload.live_url : blog.live_url;
  // Only when publishing is being completed (or the URL cleared), so an
  // unrelated edit to an already-published blog is never blocked.
  const publisherJustCompleted =
    nextPublisherStatus === "completed" && blog.publisher_status !== "completed";
  if (
    nextPublisherStatus === "completed" &&
    (publisherJustCompleted || payload.live_url !== undefined) &&
    !nextLiveUrl?.trim()
  ) {
    return NextResponse.json(
      { error: "Add the live URL before marking publishing complete." },
      { status: 400 }
    );
  }
  if (nextPublisherStatus === "completed" && nextWriterStatus !== "completed") {
    return NextResponse.json(
      { error: "Writer status must be completed before publisher completion" },
      { status: 400 }
    );
  }

  const updatePayload: Record<string, string | boolean | null> = {};
  if (payload.title !== undefined) {
    updatePayload.title = payload.title;
  }
  if (payload.site !== undefined) {
    updatePayload.site = payload.site;
  }
  if (payload.writer_id !== undefined) {
    updatePayload.writer_id = payload.writer_id;
  }
  if (payload.publisher_id !== undefined) {
    updatePayload.publisher_id = payload.publisher_id;
  }
  if (payload.writer_status !== undefined) {
    updatePayload.writer_status = payload.writer_status;
  }
  if (payload.publisher_status !== undefined) {
    updatePayload.publisher_status = payload.publisher_status;
  } else if (shouldAutoJogPublisher) {
    updatePayload.publisher_status = nextPublisherStatus;
  }
  if (payload.google_doc_url !== undefined) {
    updatePayload.google_doc_url = payload.google_doc_url;
  }
  if (payload.live_url !== undefined) {
    updatePayload.live_url = payload.live_url;
  }
  if (payload.scheduled_publish_date !== undefined) {
    updatePayload.scheduled_publish_date = payload.scheduled_publish_date;
    if (payload.target_publish_date === undefined) {
      updatePayload.target_publish_date = payload.scheduled_publish_date;
    }
  }
  if (payload.display_published_date !== undefined) {
    updatePayload.display_published_date = payload.display_published_date;
  }
  if (payload.target_publish_date !== undefined) {
    updatePayload.target_publish_date = payload.target_publish_date;
  }
  if (payload.actual_published_at !== undefined) {
    updatePayload.actual_published_at = payload.actual_published_at;
  }
  if (payload.is_archived !== undefined) {
    updatePayload.is_archived = payload.is_archived;
  }

  const { data: updatedRow, error: updateError } = await auth.context.adminClient
    .from("blogs")
    .update(updatePayload)
    .eq("id", id)
    .eq("updated_at", blog.updated_at)
    .select(BLOG_SELECT_WITH_DATES_WITH_RELATIONS)
    .maybeSingle();
  if (updateError) {
    // 23514: a database rule on required fields; the caller can fix it.
    if (updateError.code === "23514") {
      return NextResponse.json(
        { error: "A required field is missing for this stage. Check the Google Doc and live URL." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Failed to update blog. Please try again." },
      { status: 500 }
    );
  }
  if (!updatedRow) {
    return NextResponse.json(
      { error: "Concurrent modification detected. Refresh and retry." },
      { status: 409 }
    );
  }

  const updatedBlog = normalizeBlogRow(updatedRow as Record<string, unknown>);

  const slackEmissions: Array<{
    eventType:
      | "writer_assigned"
      | "publisher_assigned"
      | "writer_submitted"
      | "writer_changes_requested"
      | "publisher_review"
      | "ready_to_publish"
      | "published";
    targetUserId?: string | null;
  }> = [];
  if (requestedWriterAssignmentChange && payload.writer_id) {
    slackEmissions.push({
      eventType: "writer_assigned",
      targetUserId: payload.writer_id,
    });
  }
  if (requestedPublisherAssignmentChange && payload.publisher_id) {
    slackEmissions.push({
      eventType: "publisher_assigned",
      targetUserId: payload.publisher_id,
    });
  }
  const writerMovedTo =
    payload.writer_status !== blog.writer_status ? payload.writer_status : undefined;
  if (writerMovedTo === "pending_review") {
    slackEmissions.push({ eventType: "writer_submitted" });
  }
  if (writerMovedTo === "needs_revision") {
    slackEmissions.push({ eventType: "writer_changes_requested", targetUserId: nextWriterId });
  }
  if (
    payload.publisher_status === "pending_review" &&
    blog.publisher_status !== "pending_review"
  ) {
    slackEmissions.push({ eventType: "publisher_review" });
  }
  if (writerJustCompleted) {
    slackEmissions.push({
      eventType: "ready_to_publish",
      targetUserId: nextPublisherId,
    });
  }
  if (
    payload.publisher_status !== undefined &&
    payload.publisher_status === "completed" &&
    payload.publisher_status !== blog.publisher_status
  ) {
    slackEmissions.push({
      eventType: "published",
    });
  }

  // One at a time so the first message starts the item's thread for the rest.
  for (const emission of payload.notify === false ? [] : slackEmissions) {
    await emitWorkflowSlackEvent(auth.context.adminClient, {
      eventType: emission.eventType,
      blogId: id,
      title: updatedBlog.title,
      site: updatedBlog.site,
      actorUserId: auth.context.userId,
      targetUserId: emission.targetUserId ?? undefined,
    });
  }
  // Edits that post nothing (title, date, owner) still change the card.
  if (payload.notify !== false && slackEmissions.length === 0) {
    await refreshSlackCard(auth.context.adminClient, {
      kind: "blog",
      id,
      title: updatedBlog.title,
      site: updatedBlog.site,
    });
  }
  return NextResponse.json({ blog: updatedBlog }, { status: 200 });
});
