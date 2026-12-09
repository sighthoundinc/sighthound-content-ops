import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { withApiContract } from "@/lib/api-contract";
import {
  BLOG_SELECT_WITH_DATES_WITH_RELATIONS,
  normalizeBlogRow,
} from "@/lib/blog-schema";
import { hasPermission, authenticateRequest } from "@/lib/server-permissions";
import { POST as transitionBlog } from "@/app/api/blogs/[id]/transition/route";
import { runAsMcpActor } from "@/lib/mcp/actor-context";
import { recordInAppNotifications } from "@/lib/in-app-notify";
import { emitWorkflowSlackEvent } from "@/lib/server-slack-emitter";
import { resolveRefreshOf } from "@/lib/content-refresh";
import type { PublisherStageStatus, WriterStageStatus } from "@/lib/types";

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

const createBlogPayloadSchema = z
  .object({
    title: z.string().trim().min(1),
    slug: z.string().trim().min(1).optional(),
    site: z.enum(["sighthound.com", "redactor.com"]),
    writer_id: z.string().uuid().nullable().optional(),
    publisher_id: z.string().uuid().nullable().optional(),
    writer_status: z.enum(WRITER_STAGE_STATUSES).optional(),
    publisher_status: z.enum(PUBLISHER_STAGE_STATUSES).optional(),
    google_doc_url: z.string().url().nullable().optional(),
    scheduled_publish_date: z.string().date().nullable().optional(),
    display_published_date: z.string().date().nullable().optional(),
    target_publish_date: z.string().date().nullable().optional(),
    refresh_of_blog_id: z.string().uuid().optional(),
  })
  .strict();

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

export const POST = withApiContract(async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  if (!hasPermission(auth.context, "create_blog")) {
    return NextResponse.json({ error: "Permission denied" }, { status: 403 });
  }

  const rawPayload = (await request.json().catch(() => ({}))) as unknown;
  const parsedPayload = createBlogPayloadSchema.safeParse(rawPayload);
  if (!parsedPayload.success) {
    return NextResponse.json(
      {
        error:
          parsedPayload.error.issues[0]?.message ?? "Invalid blog create payload",
      },
      { status: 400 }
    );
  }
  const payload = parsedPayload.data;

  const writerId = payload.writer_id ?? null;
  const publisherId = payload.publisher_id ?? null;
  const writerStatus: WriterStageStatus =
    payload.writer_status ?? (writerId ? "in_progress" : "not_started");
  const publisherStatus: PublisherStageStatus =
    payload.publisher_status ?? "not_started";

  if (
    writerId &&
    writerId !== auth.context.userId &&
    !hasPermission(auth.context, "change_writer_assignment")
  ) {
    return NextResponse.json(
      { error: "Permission denied for writer assignment changes" },
      { status: 403 }
    );
  }
  if (
    publisherId &&
    publisherId !== auth.context.userId &&
    !hasPermission(auth.context, "change_publisher_assignment")
  ) {
    return NextResponse.json(
      { error: "Permission denied for publisher assignment changes" },
      { status: 403 }
    );
  }
  if (!writerId && writerStatus !== "not_started") {
    return NextResponse.json(
      { error: "Assign a writer before setting writing status" },
      { status: 400 }
    );
  }
  if (!publisherId && publisherStatus !== "not_started") {
    return NextResponse.json(
      { error: "Assign a publisher before setting publishing status" },
      { status: 400 }
    );
  }

  const scheduledPublishDate = payload.scheduled_publish_date ?? null;
  const targetPublishDate =
    payload.target_publish_date ?? payload.scheduled_publish_date ?? null;
  const displayPublishDate =
    payload.display_published_date ??
    payload.scheduled_publish_date ??
    payload.target_publish_date ??
    null;

  let refreshFields = {};
  if (payload.refresh_of_blog_id) {
    const { data: original, error: originalError } = await auth.context.adminClient
      .from("blogs")
      .select("id,site,overall_status,live_url,kind")
      .eq("id", payload.refresh_of_blog_id)
      .maybeSingle();
    if (originalError) {
      return NextResponse.json({ error: "Couldn't load the blog to refresh." }, { status: 500 });
    }
    const resolved = resolveRefreshOf(original, payload.site);
    if ("error" in resolved) {
      return NextResponse.json({ error: resolved.error }, { status: 400 });
    }
    refreshFields = resolved.fields;
  }

  const { data: createdRow, error: createError } = await auth.context.adminClient
    .from("blogs")
    .insert({
      ...refreshFields,
      title: payload.title,
      slug: payload.slug ?? slugify(payload.title),
      site: payload.site,
      writer_id: writerId,
      publisher_id: publisherId,
      writer_status: writerStatus,
      publisher_status: publisherStatus,
      google_doc_url: payload.google_doc_url ?? null,
      scheduled_publish_date: scheduledPublishDate,
      display_published_date: displayPublishDate,
      target_publish_date: targetPublishDate,
      created_by: auth.context.userId,
    })
    .select(BLOG_SELECT_WITH_DATES_WITH_RELATIONS)
    .maybeSingle();

  if (createError) {
    const conflict = createError.code === "23505";
    return NextResponse.json(
      {
        error: conflict
          ? "A blog with this slug already exists."
          : "Couldn't create blog. Please try again.",
      },
      { status: conflict ? 409 : 500 }
    );
  }
  if (!createdRow) {
    return NextResponse.json(
      { error: "Couldn't create blog. Please try again." },
      { status: 500 }
    );
  }

  const createdBlog = normalizeBlogRow(createdRow as Record<string, unknown>);
  await emitWorkflowSlackEvent(auth.context.adminClient, {
    eventType: "blog_created",
    blogId: createdBlog.id,
    title: createdBlog.title,
    site: createdBlog.site,
    actorUserId: auth.context.userId,
    targetUserId: writerId ?? undefined,
  });
  // "Created" is off by default; a writer other than the creator still needs to hear.
  // A blog can be created already assigned, or already part-way through.
  const onCreate: Array<[Parameters<typeof emitWorkflowSlackEvent>[1]["eventType"], string | null]> = [
    ["writer_assigned", writerId && writerId !== auth.context.userId ? writerId : null],
    ["publisher_assigned", publisherId && publisherId !== auth.context.userId ? publisherId : null],
    ["writer_submitted", writerStatus === "pending_review" ? "-" : null],
    ["ready_to_publish", writerStatus === "completed" && publisherId ? publisherId : null],
    ["publisher_review", publisherStatus === "pending_review" ? "-" : null],
  ];
  for (const [eventType, target] of onCreate) {
    if (!target) continue;
    await emitWorkflowSlackEvent(auth.context.adminClient, {
      eventType,
      blogId: createdBlog.id,
      title: createdBlog.title,
      site: createdBlog.site,
      actorUserId: auth.context.userId,
      targetUserId: target === "-" ? undefined : target,
    });
  }

  return NextResponse.json({ blog: createdBlog }, { status: 201 });
});

const bulkUpdatePayloadSchema = z
  .object({
    blog_ids: z.array(z.string().uuid()).min(1).max(100),
    changes: z
      .object({
        writer_id: z.string().uuid().nullable().optional(),
        publisher_id: z.string().uuid().nullable().optional(),
        writer_status: z.enum(WRITER_STAGE_STATUSES).optional(),
        publisher_status: z.enum(PUBLISHER_STAGE_STATUSES).optional(),
      })
      .strict()
      .refine((changes) => Object.keys(changes).length > 0, {
        message: "Choose at least one change",
      }),
  })
  .strict();

function describeBulkChanges(
  changes: z.infer<typeof bulkUpdatePayloadSchema>["changes"],
  nameById: Map<string, string>
) {
  const label = (value: string) => value.replace(/_/g, " ");
  const person = (id: string | null) => (id ? nameById.get(id) ?? "someone" : "nobody");
  const parts: string[] = [];
  if (changes.writer_id !== undefined) parts.push(`writer: ${person(changes.writer_id)}`);
  if (changes.publisher_id !== undefined) parts.push(`publisher: ${person(changes.publisher_id)}`);
  if (changes.writer_status) parts.push(`writing: ${label(changes.writer_status)}`);
  if (changes.publisher_status) parts.push(`publishing: ${label(changes.publisher_status)}`);
  return parts.join(", ");
}

// Bulk edit: each blog goes through the transition route (same rules as a
// single edit) with its own Slack posts turned off, then one summary is sent.
export const PATCH = withApiContract(async function PATCH(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const parsed = bulkUpdatePayloadSchema.safeParse(
    await request.json().catch(() => ({}))
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid bulk update" },
      { status: 400 }
    );
  }
  const { blog_ids: blogIds, changes } = parsed.data;

  const updated: Array<{ id: string; title: string; site: string }> = [];
  const failed: Array<{ id: string; error: string }> = [];
  // Who held each blog before, so only real changes notify anyone.
  const { data: before } = await auth.context.adminClient
    .from("blogs")
    .select("id,writer_id,publisher_id")
    .in("id", blogIds);
  const previousOwner = new Map((before ?? []).map((row) => [row.id, row]));
  for (const id of Array.from(new Set(blogIds))) {
    const response = await runAsMcpActor(auth.context, () =>
      transitionBlog(
        new NextRequest(new URL(`/api/blogs/${id}/transition`, request.url), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...changes, notify: false }),
        }),
        { params: Promise.resolve({ id }) }
      )
    );
    const body = (await response.json().catch(() => null)) as {
      blog?: { title?: string; site?: string };
      error?: string;
    } | null;
    if (response.ok && body?.blog) {
      updated.push({ id, title: body.blog.title ?? "Untitled blog", site: body.blog.site ?? "sighthound.com" });
    } else {
      failed.push({ id, error: body?.error ?? `Request failed (${response.status}).` });
    }
  }

  if (updated.length > 0) {
    const personIds = [changes.writer_id, changes.publisher_id].filter(
      (value): value is string => typeof value === "string"
    );
    const nameById = new Map<string, string>();
    if (personIds.length > 0) {
      const { data } = await auth.context.adminClient
        .from("profiles")
        .select("id,full_name")
        .in("id", personIds);
      for (const row of data ?? []) nameById.set(row.id, row.full_name);
    }
    // Bulk edits skip the per-blog events, so tell new assignees here.
    for (const [eventType, personId] of [
      ["writer_assigned", changes.writer_id],
      ["publisher_assigned", changes.publisher_id],
    ] as const) {
      if (!personId) continue;
      for (const blog of updated) {
        const previous = previousOwner.get(blog.id);
        const unchanged =
          eventType === "writer_assigned"
            ? previous?.writer_id === personId
            : previous?.publisher_id === personId;
        if (unchanged) continue;
        await recordInAppNotifications(auth.context.adminClient, {
          eventType,
          blogId: blog.id,
          title: blog.title,
          actorUserId: auth.context.userId,
          targetUserIds: [personId],
        });
      }
    }
    await emitWorkflowSlackEvent(auth.context.adminClient, {
      eventType: "blogs_bulk_updated",
      blogId: updated[0].id,
      title: `${updated.length} blog${updated.length === 1 ? "" : "s"} updated`,
      site: updated[0].site,
      actorUserId: auth.context.userId,
      itemTitles: updated.map((blog) => blog.title),
      changeSummary: describeBulkChanges(changes, nameById),
    });
  }

  return NextResponse.json(
    {
      updated: updated.map((blog) => blog.id),
      failed,
      ...(updated.length === 0 ? { error: failed[0]?.error ?? "No blogs were updated." } : {}),
    },
    { status: updated.length === 0 ? 400 : 200 }
  );
});
