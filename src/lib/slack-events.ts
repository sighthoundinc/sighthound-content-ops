// Which Slack alerts exist, which are on by default, and the admin's overrides
// (app_settings.slack_settings). Shared by the emitter and the Settings form.
import type { createAdminClient } from "@/lib/supabase/server";

export const SLACK_ALERTS = [
  { key: "writer_assigned", label: "Blog writer assigned", on: true },
  { key: "writer_submitted", label: "Blog draft submitted for review", on: true },
  { key: "writer_changes_requested", label: "Blog revision requested", on: true },
  { key: "publisher_assigned", label: "Blog publisher assigned", on: true },
  { key: "ready_to_publish", label: "Blog ready to publish", on: true },
  { key: "publisher_review", label: "Blog publishing awaiting approval", on: true },
  { key: "published", label: "Blog published", on: true },
  { key: "blog_created", label: "Blog created", on: false },
  { key: "blog_comment_created", label: "Blog comment", on: true },
  { key: "blogs_bulk_updated", label: "Bulk blog edit", on: true },
  { key: "social_assigned", label: "Social post assigned", on: true },
  { key: "social_submitted_for_review", label: "Social post submitted for review", on: true },
  { key: "social_changes_requested", label: "Social post changes requested", on: true },
  { key: "social_ready_to_publish", label: "Social post ready to publish", on: true },
  { key: "social_published", label: "Social post published", on: true },
  { key: "social_post_created", label: "Social post created", on: false },
  { key: "social_creative_approved", label: "Social post creative approved", on: false },
  { key: "social_awaiting_live_link", label: "Social post awaiting live link", on: false },
  { key: "social_comment_created", label: "Social post comment", on: true },
  { key: "overdue_digest", label: "Daily list of overdue work (weekdays)", on: true },
] as const;

export type SlackSettings = {
  events?: Record<string, boolean>;
  comments?: "full" | "short";
  // Hours 0-23 in the workspace timezone; equal or missing means off.
  quietStart?: number | null;
  quietEnd?: number | null;
};

type AdminClient = ReturnType<typeof createAdminClient>;

export function isSlackAlertEnabled(settings: SlackSettings, eventType: string) {
  return (
    settings.events?.[eventType] ??
    SLACK_ALERTS.find((alert) => alert.key === eventType)?.on ??
    true
  );
}

// Any failure (including the column not migrated yet) means the defaults.
export async function loadSlackSettings(adminClient: AdminClient): Promise<SlackSettings> {
  try {
    const { data } = await adminClient
      .from("app_settings")
      .select("slack_settings")
      .eq("id", 1)
      .maybeSingle();
    return (data?.slack_settings as SlackSettings | null) ?? {};
  } catch {
    return {};
  }
}

// Seconds-since-epoch when quiet hours end, or undefined when not quiet.
export function quietHoursPostAt(
  settings: SlackSettings,
  timezone: string,
  now = new Date()
): number | undefined {
  const { quietStart: start, quietEnd: end } = settings;
  if (typeof start !== "number" || typeof end !== "number" || start === end) {
    return undefined;
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hourCycle: "h23",
    hour: "numeric",
    minute: "numeric",
  }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === "hour")?.value);
  const minute = Number(parts.find((p) => p.type === "minute")?.value);
  const quiet = start < end ? hour >= start && hour < end : hour >= start || hour < end;
  if (!quiet) return undefined;
  const minutesLeft = ((end - hour + 24) % 24) * 60 - minute;
  return Math.floor(now.getTime() / 1000) + minutesLeft * 60;
}

export async function getQuietHoursPostAt(adminClient: AdminClient, settings: SlackSettings) {
  if (typeof settings.quietStart !== "number") return undefined;
  try {
    const { data } = await adminClient
      .from("app_settings")
      .select("timezone")
      .eq("id", 1)
      .maybeSingle();
    return quietHoursPostAt(settings, data?.timezone || "America/Chicago");
  } catch {
    return undefined;
  }
}
