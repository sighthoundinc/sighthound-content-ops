/**
 * Who has to act on a record right now.
 *
 * One definition shared by the assignee pill, "who has this" answers and the
 * model snapshot, built on the same helpers the Tasks page uses, so Ask AI
 * can't name a different person than the rest of the app.
 */

import {
  getPublisherTaskActionState,
  getWriterTaskActionState,
} from "@/lib/task-action-state";
import { getWorkflowStage } from "@/lib/status";
import type { PublisherStageStatus, WriterStageStatus } from "@/lib/types";
import type { FactContext } from "./fact-provider";

export interface ActingParty {
  /** Display name; absent when the person isn't named (for example "a reviewer"). */
  name?: string;
  role: string;
}

export function getActingParty(facts: FactContext): ActingParty | null {
  if (!facts) return null;

  if (facts.kind === "blog") {
    const writerStatus = (facts.writerStatus ?? "not_started") as WriterStageStatus;
    const publisherStatus = (facts.publisherStatus ?? "not_started") as PublisherStageStatus;
    const stage = getWorkflowStage({ writerStatus, publisherStatus });
    if (stage === "published") return null;
    if (stage === "writing") {
      return getWriterTaskActionState(writerStatus) === "action_required"
        ? { name: facts.writerName, role: "Writer" }
        : { role: "Reviewer" };
    }
    return getPublisherTaskActionState(writerStatus, publisherStatus) === "action_required"
      ? { name: facts.publisherName, role: "Publisher" }
      : { role: "Reviewer" };
  }

  if (facts.kind === "social_post") {
    if (facts.status === "published") return null;
    if (facts.status === "in_review" || facts.status === "creative_approved") {
      return { name: facts.reviewerName, role: "Reviewer" };
    }
    if (facts.assignedToName) return { name: facts.assignedToName, role: "Assigned to" };
    return { name: facts.creatorName, role: "Creator" };
  }

  return facts.creatorName ? { name: facts.creatorName, role: "Submitted by" } : null;
}

/**
 * Owner id for a blog's current stage: the writer while writing, the publisher
 * afterwards. (The record's `writer_id` is the owner only during writing.)
 */
export function getBlogOwnerId(blog: {
  writer_status: string | null;
  publisher_status: string | null;
  writer_id: string | null;
  publisher_id: string | null;
  created_by: string | null;
}): string | null {
  const stage = getWorkflowStage({
    writerStatus: (blog.writer_status ?? "not_started") as WriterStageStatus,
    publisherStatus: (blog.publisher_status ?? "not_started") as PublisherStageStatus,
  });
  const owner = stage === "writing" ? blog.writer_id : blog.publisher_id;
  return owner ?? blog.writer_id ?? blog.created_by;
}
