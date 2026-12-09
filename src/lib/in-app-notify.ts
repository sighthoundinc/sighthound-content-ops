// Writes bell notifications for the people a change is waiting on. Called from
// the Slack emitter so both channels share one list of events; Slack on/off and
// mute do not affect the bell.
import type { NotificationInput } from "@/lib/notification-types";
import { resolveActiveProfileContext } from "@/lib/server-permissions";
import type { createAdminClient } from "@/lib/supabase/server";

type AdminClient = ReturnType<typeof createAdminClient>;

const EVENTS: Record<string, [NotificationInput["type"], string]> = {
  writer_assigned: ["task_assigned", "You are the writer"],
  publisher_assigned: ["task_assigned", "You are the publisher"],
  social_assigned: ["task_assigned", "A social post was assigned to you"],
  writer_submitted: ["submitted_for_review", "Draft submitted for review"],
  publisher_review: ["submitted_for_review", "Publishing awaits approval"],
  social_submitted_for_review: ["submitted_for_review", "Submitted for your review"],
  writer_changes_requested: ["awaiting_action", "Revision requested"],
  social_changes_requested: ["awaiting_action", "Changes requested"],
  ready_to_publish: ["awaiting_action", "Ready for you to publish"],
  social_creative_approved: ["awaiting_action", "Creative approved"],
  social_ready_to_publish: ["awaiting_action", "Ready for you to publish"],
  social_awaiting_live_link: ["awaiting_action", "Live link needed"],
  published: ["published", "Published"],
  social_published: ["published", "Published"],
  blog_comment_created: ["stage_changed", "New comment"],
  social_comment_created: ["stage_changed", "New comment"],
};

// Comments and publications go to everyone who owns the item; anything else
// with no named person stays quiet rather than telling the wrong one.
const OWNER_EVENTS = new Set([
  "published",
  "social_published",
  "blog_comment_created",
  "social_comment_created",
]);

// Blogs have no reviewer field: whoever may request revisions reviews them.
const REVIEWER_EVENTS = new Set(["writer_submitted", "publisher_review"]);

const AI_NOTICE_TITLE = "Ask AI is running on its basic view";

// One bell notice a day for admins when the AI model is skipped for billing,
// quota or configuration reasons, so the problem is seen without anyone
// having to ask the assistant.
export async function notifyAdminsAiUnavailable(adminClient: AdminClient, reason: string) {
  try {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data: recent } = await adminClient
      .from("user_notifications")
      .select("id")
      .eq("title", AI_NOTICE_TITLE)
      .gte("created_at", since)
      .limit(1);
    if ((recent ?? []).length > 0) return;
    const { data: admins } = await adminClient
      .from("profiles")
      .select("id")
      .eq("is_active", true)
      .or("role.eq.admin,user_roles.cs.{admin}");
    const rows = (admins ?? []).map((admin: { id: string }) => ({
      user_id: admin.id,
      type: "awaiting_action",
      title: AI_NOTICE_TITLE,
      message: `Because ${reason}.`,
      href: "/settings",
    }));
    if (rows.length === 0) return;
    const { error } = await adminClient.from("user_notifications").insert(rows);
    if (error) console.warn("[notifyAdminsAiUnavailable] failed", error.message);
  } catch (error) {
    console.warn("[notifyAdminsAiUnavailable] failed", error);
  }
}

export async function recordInAppNotifications(
  adminClient: AdminClient,
  input: {
    eventType: string;
    blogId?: string;
    socialPostId?: string;
    title: string;
    actorUserId?: string | null;
    targetUserIds: Array<string | null | undefined>;
  }
) {
  const event = EVENTS[input.eventType];
  const contentId = input.socialPostId ?? input.blogId;
  if (!event || !contentId) return;

  try {
    let recipients: Array<string | null | undefined> = input.targetUserIds;
    if (REVIEWER_EVENTS.has(input.eventType)) {
      const { data } = await adminClient.from("profiles").select("id").eq("is_active", true);
      const reviewers: string[] = [];
      for (const row of data ?? []) {
        const context = await resolveActiveProfileContext(row.id, adminClient);
        if (context?.permissions.has("request_revision")) reviewers.push(row.id);
      }
      recipients = reviewers;
    } else if (OWNER_EVENTS.has(input.eventType)) {
      const { data } = await adminClient
        .from(input.socialPostId ? "social_posts" : "blogs")
        .select(
          input.socialPostId
            ? "created_by,worker_user_id,reviewer_user_id"
            : "created_by,writer_id,publisher_id"
        )
        .eq("id", contentId)
        .maybeSingle();
      recipients = Object.values((data ?? {}) as Record<string, string | null>);
    }

    const userIds = Array.from(new Set(recipients)).filter(
      (id): id is string => Boolean(id) && id !== input.actorUserId
    );
    if (userIds.length === 0) return;

    // shortcut: rows are never pruned, add a cleanup if the table grows large.
    const { error } = await adminClient.from("user_notifications").insert(
      userIds.map((userId) => ({
        user_id: userId,
        type: event[0],
        title: event[1],
        message: input.title,
        href: input.socialPostId ? `/social-posts/${contentId}` : `/blogs/${contentId}`,
      }))
    );
    if (error) console.warn("[recordInAppNotifications] failed", error.message);
  } catch (error) {
    console.warn("[recordInAppNotifications] failed", error);
  }
}
