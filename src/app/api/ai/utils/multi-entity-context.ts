/**
 * Multi-entity workspace context.
 *
 * When the user asks workspace-wide questions ("what's blocked this week?",
 * "who is waiting on me?"), we aggregate a compact, read-only snapshot of the
 * team's open blogs and social posts, with the caller's own items marked.
 * RLS is enforced by using the caller's authenticated Supabase client, so the
 * snapshot only ever contains rows that user may already read in the app.
 *
 * Items carry friendly labels and names only (no raw status keys or user ids)
 * and the list is capped so Gemini doesn't receive bloated prompts.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { ACTIVE_SOCIAL_STATUSES } from "@/lib/task-logic";
import { getWorkflowStage, WORKFLOW_STAGE_LABELS } from "@/lib/status";
import {
  getPublisherTaskActionState,
  getSelectedBlogTaskCandidate,
  getWriterTaskActionState,
  type BlogTaskAssignmentEntry,
} from "@/lib/task-action-state";
import { getStatusActorId } from "@/lib/social-post-workflow";
import type {
  PublisherStageStatus,
  SocialPostStatus,
  WriterStageStatus,
} from "@/lib/types";
import { CANONICAL_STATUS_LABELS } from "./canonical-labels";
import { todayInTimezone } from "./humanize";
import type { AskAISafeLink } from "./safe-links";

export interface WorkspaceItem {
  kind: "blog" | "social_post";
  id: string;
  title: string;
  site?: string | null;
  /** Friendly stage label, e.g. "Writing: Needs Revision" or "In Review". */
  stage: string;
  /** Who has to act next. Null when nobody is assigned or it sits in review with no named reviewer. */
  waitingOn: string | null;
  scheduledDate?: string | null;
  overdue: boolean;
  daysSinceUpdate: number | null;
  /** The caller is writer / publisher / creator / worker / reviewer on it. */
  mine: boolean;
  /** The next action is the caller's. */
  awaitingMe: boolean;
}

export interface WorkspaceSnapshot {
  userId: string;
  /** Totals across the team, counted before the item cap. */
  blogsCount: number;
  socialCount: number;
  overdueCount: number;
  mineCount: number;
  awaitingMeCount: number;
  /** True when the team has more open items than `items` holds. */
  truncated: boolean;
  /** Names of teammates who have a move waiting, for "what is X working on?". */
  people: string[];
  items: WorkspaceItem[];
}

export const WORKSPACE_MAX_ITEMS = 40;
// shortcut: one page of each table, raise (or page) if the team keeps more open work than this.
const FETCH_LIMIT = 200;

export type WorkspaceBlogRow = {
  id: string;
  title: string | null;
  site: string | null;
  writer_status: string | null;
  publisher_status: string | null;
  writer_id: string | null;
  publisher_id: string | null;
  scheduled_publish_date: string | null;
  updated_at: string | null;
};

export type WorkspaceSocialRow = {
  id: string;
  title: string | null;
  status: string | null;
  scheduled_date: string | null;
  updated_at: string | null;
  created_by: string | null;
  worker_user_id: string | null;
  reviewer_user_id: string | null;
};

function label(status: string): string {
  return CANONICAL_STATUS_LABELS[status] ?? status.replace(/_/g, " ");
}

function daysBetween(fromIso: string | null, now: Date): number | null {
  if (!fromIso) return null;
  const t = new Date(fromIso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((now.getTime() - t) / 86_400_000));
}

/** Date-only comparison: something scheduled today is not overdue yet. */
function isOverdue(scheduled: string | null, today: string): boolean {
  return !!scheduled && scheduled.slice(0, 10) < today;
}

/**
 * Pure assembly of the snapshot from already-fetched rows.
 * `today` is YYYY-MM-DD in the user's timezone.
 */
export function summariseWorkspace(input: {
  userId: string;
  blogs: WorkspaceBlogRow[];
  social: WorkspaceSocialRow[];
  names: Map<string, string>;
  today: string;
  now?: Date;
  // The caller's pending review assignments per blog, as My Tasks counts them.
  reviewAssignments?: Map<string, BlogTaskAssignmentEntry[]>;
}): WorkspaceSnapshot {
  const { userId, names, today } = input;
  const now = input.now ?? new Date();
  const nameOf = (id: string | null) => (id ? names.get(id) ?? null : null);

  const blogItems: WorkspaceItem[] = input.blogs.map((row) => {
    const writerStatus = (row.writer_status ?? "not_started") as WriterStageStatus;
    const publisherStatus = (row.publisher_status ?? "not_started") as PublisherStageStatus;
    const workflowStage = getWorkflowStage({ writerStatus, publisherStatus });
    const reviewEntries = input.reviewAssignments?.get(row.id) ?? [];
    const myTask = getSelectedBlogTaskCandidate({
      userId,
      writerId: row.writer_id,
      publisherId: row.publisher_id,
      writerStatus,
      publisherStatus,
      assignmentEntries: reviewEntries,
    });
    const inWriting = workflowStage === "writing";
    // Same rules the Tasks page uses to decide whose move it is.
    const actorId = inWriting
      ? getWriterTaskActionState(writerStatus) === "action_required"
        ? row.writer_id
        : null
      : getPublisherTaskActionState(writerStatus, publisherStatus) === "action_required"
        ? row.publisher_id
        : null;
    return {
      kind: "blog",
      id: row.id,
      title: row.title ?? "Untitled blog",
      site: row.site,
      // Same stage names the rest of the app uses; "Ready for Publishing"
      // is writing done with publishing not started yet.
      stage:
        workflowStage === "writing"
          ? `Writing: ${label(writerStatus)}`
          : workflowStage === "ready"
            ? WORKFLOW_STAGE_LABELS.ready
            : `Publishing: ${label(publisherStatus)}`,
      waitingOn: nameOf(actorId),
      scheduledDate: row.scheduled_publish_date,
      overdue: isOverdue(row.scheduled_publish_date, today),
      daysSinceUpdate: daysBetween(row.updated_at, now),
      mine:
        row.writer_id === userId ||
        row.publisher_id === userId ||
        reviewEntries.length > 0,
      // The same function My Tasks and the dashboard use, so the counts agree.
      awaitingMe: myTask?.actionState === "action_required",
    };
  });

  const socialItems: WorkspaceItem[] = input.social.map((row) => {
    const status = (row.status ?? "draft") as SocialPostStatus;
    const actorId = getStatusActorId(status, row.worker_user_id, row.reviewer_user_id);
    return {
      kind: "social_post",
      id: row.id,
      title: row.title ?? "Untitled post",
      site: null,
      stage: label(status),
      waitingOn: nameOf(actorId),
      scheduledDate: row.scheduled_date,
      // A post awaiting its live link already went out on its date.
      overdue: status !== "awaiting_live_link" && isOverdue(row.scheduled_date, today),
      daysSinceUpdate: daysBetween(row.updated_at, now),
      mine:
        row.created_by === userId ||
        row.worker_user_id === userId ||
        row.reviewer_user_id === userId,
      awaitingMe: actorId === userId,
    };
  });

  const all = [...blogItems, ...socialItems].sort((a, b) => {
    // The caller's own moves first, then their other items, then overdue, then earliest date.
    if (a.awaitingMe !== b.awaitingMe) return a.awaitingMe ? -1 : 1;
    if (a.mine !== b.mine) return a.mine ? -1 : 1;
    if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
    return (a.scheduledDate ?? "9999").localeCompare(b.scheduledDate ?? "9999");
  });

  return {
    userId,
    blogsCount: blogItems.length,
    socialCount: socialItems.length,
    overdueCount: all.filter((item) => item.overdue).length,
    mineCount: all.filter((item) => item.mine).length,
    awaitingMeCount: all.filter((item) => item.awaitingMe).length,
    truncated: all.length > WORKSPACE_MAX_ITEMS,
    people: Array.from(
      new Set(all.map((item) => item.waitingOn).filter((name): name is string => Boolean(name)))
    ),
    items: all.slice(0, WORKSPACE_MAX_ITEMS),
  };
}

export async function buildWorkspaceSnapshot(
  supabase: SupabaseClient,
  userId: string,
  timeZone = "America/New_York"
): Promise<WorkspaceSnapshot> {
  const [blogResult, socialResult, assignmentResult] = await Promise.all([
    supabase
      .from("blogs")
      .select(
        "id, title, site, writer_status, publisher_status, writer_id, publisher_id, scheduled_publish_date, updated_at"
      )
      .neq("publisher_status", "completed")
      .eq("is_archived", false)
      .limit(FETCH_LIMIT),
    supabase
      .from("social_posts")
      .select(
        "id, title, status, scheduled_date, updated_at, created_by, worker_user_id, reviewer_user_id"
      )
      .in("status", ACTIVE_SOCIAL_STATUSES)
      .limit(FETCH_LIMIT),
    // The caller's pending review tasks: My Tasks counts these as waiting on them.
    supabase
      .from("task_assignments")
      .select("blog_id,task_type")
      .eq("assigned_to_user_id", userId)
      .eq("status", "pending"),
  ]);
  const reviewAssignments = new Map<string, BlogTaskAssignmentEntry[]>();
  // A failed read here only loses review tasks; the rest of the snapshot stands.
  for (const row of (assignmentResult.error ? [] : assignmentResult.data ?? []) as Array<{
    blog_id: string | null;
    task_type: string | null;
  }>) {
    if (
      row.blog_id &&
      (row.task_type === "writer_review" || row.task_type === "publisher_review")
    ) {
      const entries = reviewAssignments.get(row.blog_id) ?? [];
      entries.push({ taskType: row.task_type });
      reviewAssignments.set(row.blog_id, entries);
    }
  }

  // A failed read must not be reported as "the team has 0 open items".
  const failed = blogResult.error ?? socialResult.error;
  if (failed) {
    throw new Error(`Workspace snapshot query failed: ${failed.message}`);
  }
  const blogs = (blogResult.data ?? []) as WorkspaceBlogRow[];
  const social = (socialResult.data ?? []) as WorkspaceSocialRow[];

  const ids = new Set<string>();
  for (const row of blogs) {
    if (row.writer_id) ids.add(row.writer_id);
    if (row.publisher_id) ids.add(row.publisher_id);
  }
  for (const row of social) {
    if (row.worker_user_id) ids.add(row.worker_user_id);
    if (row.reviewer_user_id) ids.add(row.reviewer_user_id);
  }

  const names = new Map<string, string>();
  if (ids.size > 0) {
    const { data: profileData } = await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", [...ids]);
    for (const profile of (profileData ?? []) as Array<{ id: string; full_name: string | null }>) {
      const name = profile.full_name?.trim();
      if (name) names.set(profile.id, name);
    }
  }

  return summariseWorkspace({
    userId,
    blogs,
    social,
    names,
    reviewAssignments,
    today: todayInTimezone(timeZone),
  });
}

const FALLBACK_LIST_LIMIT = 5;
const MAX_ITEM_LINKS = 6;

/**
 * Used when the AI model is unavailable. It ignores the question, so it lists
 * what most questions are after: the caller's next moves and what is overdue.
 */
export function buildDeterministicWorkspaceAnswer(
  snapshot: WorkspaceSnapshot,
  question = ""
): string {
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  // "What is Ali working on?": list that person's open moves instead of the
  // generic summary. Matched on the full name or the first name.
  const asked = question.toLowerCase();
  const person = snapshot.people.find((name) => {
    const lower = name.toLowerCase();
    return asked.includes(lower) || asked.includes(lower.split(/\s+/)[0]!);
  });
  if (person && /\b(working|doing|on|waiting|has|have|plate|busy)\b/.test(asked)) {
    const theirs = snapshot.items.filter((item) => item.waitingOn === person);
    const lines = [
      `${person} has ${plural(theirs.length, "item")} waiting on them${snapshot.truncated ? " (in the 40 most relevant)" : ""}.`,
    ];
    for (const item of theirs.slice(0, FALLBACK_LIST_LIMIT * 2)) {
      lines.push(`- ${item.title} (${item.stage}${item.overdue ? ", past its date" : ""})`);
    }
    if (theirs.length > FALLBACK_LIST_LIMIT * 2) {
      lines.push(`- and ${theirs.length - FALLBACK_LIST_LIMIT * 2} more`);
    }
    return lines.join("\n");
  }
  const summary = [
    `The team has ${plural(snapshot.blogsCount, "blog")} and ${plural(snapshot.socialCount, "social post")} open.`,
    snapshot.mineCount > 0
      ? `You’re on ${plural(snapshot.mineCount, "item")}, and ${snapshot.awaitingMeCount} ${snapshot.awaitingMeCount === 1 ? "is" : "are"} waiting on you.`
      : "None of them are assigned to you.",
  ];
  if (snapshot.overdueCount > 0) {
    summary.push(
      `${snapshot.overdueCount} ${snapshot.overdueCount === 1 ? "is" : "are"} past the scheduled date.`
    );
  }

  const lines = [summary.join(" ")];
  const section = (heading: string, items: WorkspaceItem[], total: number) => {
    if (items.length === 0) return;
    lines.push("", heading);
    for (const item of items.slice(0, FALLBACK_LIST_LIMIT)) {
      const who = item.awaitingMe || !item.waitingOn ? "" : `, with ${item.waitingOn}`;
      lines.push(`- ${item.title} (${item.stage}${who})`);
    }
    const more = total - Math.min(items.length, FALLBACK_LIST_LIMIT);
    if (more > 0) lines.push(`- and ${more} more`);
  };

  section(
    "Waiting on you:",
    snapshot.items.filter((item) => item.awaitingMe),
    snapshot.awaitingMeCount
  );
  // Overdue items already listed above aren't repeated.
  const overdue = snapshot.items.filter((item) => item.overdue && !item.awaitingMe);
  section(
    snapshot.items.some((item) => item.overdue && item.awaitingMe) ? "Also overdue:" : "Overdue:",
    overdue,
    overdue.length
  );
  return lines.join("\n");
}

/**
 * Links to the records an answer names, in the order it names them. Matched on
 * the server by title, so record ids never go to the model.
 */
export function buildWorkspaceItemLinks(
  answer: string,
  items: WorkspaceItem[]
): AskAISafeLink[] {
  const text = answer.toLowerCase();
  return items
    .map((item) => ({ item, at: text.indexOf(item.title.trim().toLowerCase()) }))
    // Very short titles would match ordinary words.
    .filter(({ item, at }) => at >= 0 && item.title.trim().length >= 6)
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_ITEM_LINKS)
    .map(({ item }) => {
      const isBlog = item.kind === "blog";
      const label = `${isBlog ? "Blog" : "Post"}: ${item.title.trim()}`;
      return {
        key: `${item.kind}_${item.id}`,
        label: label.length > 60 ? `${label.slice(0, 59)}…` : label,
        href: `${isBlog ? "/blogs" : "/social-posts"}/${item.id}`,
        kind: "internal" as const,
      };
    });
}
