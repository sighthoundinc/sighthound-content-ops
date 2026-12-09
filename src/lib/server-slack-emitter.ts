import {
  getQuietHoursPostAt,
  isSlackAlertEnabled,
  loadSlackSettings,
} from "@/lib/slack-events";
import { loadSlackCard } from "@/lib/slack-card";
import { recordInAppNotifications } from "@/lib/in-app-notify";
import { createAdminClient } from "@/lib/supabase/server";

export type SlackWorkflowEventType =
  | "blog_created"
  | "blog_comment_created"
  | "writer_assigned"
  | "writer_completed"
  | "ready_to_publish"
  | "published"
  | "blog_publish_overdue"
  | "social_post_created"
  | "social_comment_created"
  | "social_submitted_for_review"
  | "social_changes_requested"
  | "social_creative_approved"
  | "social_ready_to_publish"
  | "social_awaiting_live_link"
  | "social_published"
  | "social_live_link_reminder"
  | "social_review_overdue"
  | "social_publish_overdue"
  | "blogs_bulk_updated"
  | "publisher_assigned"
  | "writer_submitted"
  | "writer_changes_requested"
  | "publisher_review"
  | "social_assigned"
  | "overdue_digest";

type AdminClient = ReturnType<typeof createAdminClient>;

type EmitWorkflowSlackEventInput = {
  eventType: SlackWorkflowEventType;
  blogId?: string | null;
  socialPostId?: string | null;
  title: string;
  site: string;
  commentBody?: string | null;
  actorName?: string | null;
  actorUserId?: string | null;
  targetUserName?: string | null;
  targetUserNames?: string[] | null;
  targetUserId?: string | null;
  targetUserIds?: Array<string | null | undefined>;
  // blogs_bulk_updated only: the blogs changed and what changed.
  itemTitles?: string[];
  changeSummary?: string;
  // Reviewer's reason, shown under the message.
  note?: string | null;
};

const ROLE_LABELS = new Set([
  "writer",
  "publisher",
  "editor",
  "social editor",
  "admin",
]);

function normalizeDisplayName(value: string | null | undefined): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  if (ROLE_LABELS.has(trimmed.toLowerCase())) {
    return null;
  }
  return trimmed;
}

function normalizeDisplayNameList(values: Array<string | null | undefined>) {
  const normalized: string[] = [];
  for (const value of values) {
    const candidate = normalizeDisplayName(value);
    if (!candidate || normalized.includes(candidate)) {
      continue;
    }
    normalized.push(candidate);
  }
  return normalized;
}
function normalizeCommentBody(value: string | null | undefined) {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  return trimmed;
}

async function resolveNameByUserId(adminClient: AdminClient, userIds: string[]) {
  if (userIds.length === 0) {
    return new Map<string, string>();
  }

  const { data: profileRows, error } = await adminClient
    .from("profiles")
    .select("id,full_name")
    .in("id", userIds);

  if (error) {
    console.warn("[emitWorkflowSlackEvent] failed to resolve profile names", error.message);
    return new Map<string, string>();
  }

  const nameByUserId = new Map<string, string>();
  for (const row of profileRows ?? []) {
    if (typeof row.id !== "string" || typeof row.full_name !== "string") {
      continue;
    }
    nameByUserId.set(row.id, row.full_name);
  }
  return nameByUserId;
}

export async function emitWorkflowSlackEvent(
  adminClient: AdminClient,
  input: EmitWorkflowSlackEventInput
) {
  const blogId = typeof input.blogId === "string" && input.blogId.trim().length > 0
    ? input.blogId
    : undefined;
  const socialPostId =
    typeof input.socialPostId === "string" && input.socialPostId.trim().length > 0
      ? input.socialPostId
      : undefined;

  const isDigest = input.eventType === "overdue_digest";
  if (!blogId && !socialPostId && !isDigest) {
    console.warn("[emitWorkflowSlackEvent] missing content id", input.eventType);
    return;
  }

  await recordInAppNotifications(adminClient, {
    eventType: input.eventType,
    blogId,
    socialPostId,
    title: input.title,
    actorUserId: input.actorUserId,
    targetUserIds: [input.targetUserId, ...(input.targetUserIds ?? [])],
  });

  const settings = await loadSlackSettings(adminClient);
  const enabled = isSlackAlertEnabled(settings, input.eventType);

  // Bulk and digest messages cover many items, so no per-item mute or thread.
  const contentId =
    isDigest || input.eventType === "blogs_bulk_updated"
      ? undefined
      : (socialPostId ?? blogId);
  let threadTs: string | undefined;
  if (contentId) {
    // Errors (table not migrated yet) mean: not muted, no thread.
    const { data } = await adminClient
      .from("slack_items")
      .select("thread_ts,muted")
      .eq("content_id", contentId)
      .maybeSingle();
    if (data?.muted) return;
    threadTs = data?.thread_ts ?? undefined;
  }
  // A switched-off event still refreshes an existing card so its status is true.
  if (!enabled && !threadTs) return;
  const card = contentId
    ? await loadSlackCard(adminClient, socialPostId ? "social" : "blog", contentId)
    : undefined;
  if (!enabled && !card) return;
  const postAt = isDigest ? undefined : await getQuietHoursPostAt(adminClient, settings);

  const profileIds = Array.from(
    new Set(
      [
        input.actorUserId,
        input.targetUserId,
        ...(input.targetUserIds ?? []),
      ].filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    )
  );

  const nameByUserId = await resolveNameByUserId(adminClient, profileIds);
  const actorName =
    normalizeDisplayName(input.actorName) ??
    normalizeDisplayName(input.actorUserId ? nameByUserId.get(input.actorUserId) : undefined) ??
    "Team";

  const explicitTargetNames = normalizeDisplayNameList(input.targetUserNames ?? []);
  const resolvedTargetNames = normalizeDisplayNameList(
    (input.targetUserIds ?? []).map((userId) =>
      typeof userId === "string" ? nameByUserId.get(userId) : null
    )
  );
  const targetUserNames =
    explicitTargetNames.length > 0 ? explicitTargetNames : resolvedTargetNames;
  const targetUserName =
    normalizeDisplayName(input.targetUserName) ??
    (targetUserNames.length > 0 ? targetUserNames[0] : null) ??
    normalizeDisplayName(input.targetUserId ? nameByUserId.get(input.targetUserId) : undefined) ??
    "Team";
  const commentBody = normalizeCommentBody(input.commentBody);

  try {
    const { data, error } = await adminClient.functions.invoke("slack-notify", {
      headers: { "x-slack-notify-secret": process.env.SLACK_NOTIFY_SECRET ?? "" },
      body: {
        eventType: input.eventType,
        blogId,
        socialPostId,
        title: input.title,
        site: input.site,
        actorName,
        targetUserName,
        targetUserNames: targetUserNames.length > 0 ? targetUserNames : undefined,
        commentBody,
        hideCommentBody: settings.comments === "short",
        note: input.note ?? undefined,
        threadTs,
        postAt,
        card,
        updateOnly: !enabled,
        itemTitles: input.itemTitles,
        changeSummary: input.changeSummary,
      },
    });
    // invoke() reports HTTP failures here instead of throwing.
    if (error) {
      console.warn("[emitWorkflowSlackEvent] Slack notify failed", input.eventType, error.message);
      return;
    }
    if (contentId && !threadTs && data?.ts) {
      await adminClient
        .from("slack_items")
        .upsert({ content_id: contentId, thread_ts: data.ts }, { onConflict: "content_id" });
    }
  } catch (error) {
    console.warn("[emitWorkflowSlackEvent] Slack notify failed (non-critical)", error);
  }
}

type CardTarget = { kind: "blog" | "social"; id: string; title: string; site: string };

// Rewrites an item's first Slack message after edits that send no alert. It
// only ever updates, so a switched-on event type can never turn it into a post.
// Skipped while the item is muted, like every other message for it.
export async function refreshSlackCard(adminClient: AdminClient, target: CardTarget, removed = false) {
  try {
    const { data } = await adminClient
      .from("slack_items")
      .select("thread_ts,muted")
      .eq("content_id", target.id)
      .maybeSingle();
    if (!data?.thread_ts || (data.muted && !removed)) return;
    const card = removed ? {} : await loadSlackCard(adminClient, target.kind, target.id);
    if (!card) return;
    const { error } = await adminClient.functions.invoke("slack-notify", {
      headers: { "x-slack-notify-secret": process.env.SLACK_NOTIFY_SECRET ?? "" },
      body: {
        eventType: target.kind === "blog" ? "blog_created" : "social_post_created",
        blogId: target.kind === "blog" ? target.id : undefined,
        socialPostId: target.kind === "social" ? target.id : undefined,
        title: target.title,
        site: target.site,
        threadTs: data.thread_ts,
        card,
        removed,
        updateOnly: true,
      },
    });
    if (error) console.warn("[refreshSlackCard] failed", error.message);
  } catch (error) {
    console.warn("[refreshSlackCard] failed (non-critical)", error);
  }
}

// After a delete: mark the Slack card deleted, forget the thread, and drop bell
// rows that would now link nowhere.
export async function retireSlackItem(adminClient: AdminClient, target: CardTarget) {
  await refreshSlackCard(adminClient, target, true);
  try {
    await adminClient.from("slack_items").delete().eq("content_id", target.id);
    await adminClient
      .from("user_notifications")
      .delete()
      .eq("href", target.kind === "blog" ? `/blogs/${target.id}` : `/social-posts/${target.id}`);
  } catch (error) {
    console.warn("[retireSlackItem] cleanup failed (non-critical)", error);
  }
}
