import { DEFAULT_ASK_AI_PROMPT, type AskAIIntent } from "../types";
import type { ExtractedContext } from "./context-extractor";
import type { Blocker } from "@/lib/blocker-detector";
import type { QualityIssue } from "@/lib/quality-checker";
import {
  daysBeforeToday,
  humanizeDateOnly,
  humanizeDuration,
  humanizeField,
  humanizeFieldList,
  humanizeStatus,
  todayInTimezone,
} from "./humanize";
import { getMissingFieldsForNextStage } from "./response-generator";
import { getActingParty } from "./actor";

export interface PromptRoutingInput {
  prompt?: string;
  context: ExtractedContext;
  blockers: Blocker[];
  qualityIssues: QualityIssue[];
  deterministicNextSteps: string[];
  canProceed: boolean;
}

export interface PromptRoutingResult {
  prompt: string;
  intent: AskAIIntent;
  answer: string;
  nextSteps: string[];
}

// Factual intents are checked first so questions like "what is the title"
// don't get intercepted by generic keywords such as "title" under "quality".
const INTENT_KEYWORDS: Array<{ intent: AskAIIntent; keywords: string[] }> = [
  {
    intent: "identity",
    keywords: [
      "what is the name",
      "what's the name",
      "whats the name",
      "what is the title",
      "what's the title",
      "whats the title",
      "blog name",
      "blog title",
      "what is this blog",
      "what's this blog",
      "name of this",
      "title of this",
    ],
  },
  {
    intent: "people",
    keywords: [
      "who wrote",
      "who's the writer",
      "whos the writer",
      "who is the writer",
      "who is the author",
      "who's the author",
      "who is the publisher",
      "who's the publisher",
      "who published",
      "who created",
      "who's the creator",
      "whos the creator",
      "who is the creator",
      "who submitted",
      "who posted",
      "who has this",
      "who has it",
      "who owns",
      "who is working",
      "who's working",
      "whos working",
      "whose turn",
      "who needs to act",
      "who is waiting on",
      "who's waiting on",
      "who is responsible",
      "who is assigned",
      "who is the assignee",
      "writer of this",
      "publisher of this",
      "creator of this",
    ],
  },
  {
    intent: "timeline",
    keywords: [
      "when was",
      "when did",
      "publish date",
      "published on",
      "how long",
      "how many days",
      "created on",
      "draft to publish",
      "time to publish",
      "when is",
      "is it late",
      "is this late",
      "how late",
      "overdue",
      "due date",
      "deadline",
      "scheduled for",
    ],
  },
  // Lookup/retrieval must precede `transition` so phrases like
  // "give me the link of the google doc for this published blog" aren't
  // hijacked by the "publish" keyword in the transition intent.
  {
    intent: "lookup",
    keywords: [
      "google doc",
      "google docs",
      "doc link",
      "docs link",
      "live link",
      "live url",
      "published link",
      "published url",
      "canva link",
      "canva url",
      "the link",
      "the url",
      "its link",
      "its url",
      "give me the link",
      "give me the url",
      "give me its link",
      "give me the google doc",
      "give me the doc",
      "give me the live",
      "show me the link",
      "show me the url",
      "show me the google doc",
      "share the link",
      "share the url",
      "share the google doc",
      "can you share the",
      "where is the link",
      "where is the url",
      "where is the google doc",
      "what is the link",
      "what's the link",
      "whats the link",
      "what is the url",
      "what's the url",
      "whats the url",
    ],
  },
  {
    intent: "blockers",
    keywords: ["why can't", "why cant", "cannot", "can't", "blocked", "blocking", "stuck", "why not", "issue"]
  },
  {
    intent: "requirements",
    keywords: ["required", "requirement", "mandatory", "missing field", "what fields", "need to fill", "checklist"]
  },
  {
    intent: "ownership",
    keywords: ["assigned", "owner", "ownership", "permission", "can i", "am i allowed", "who can"]
  },
  {
    intent: "transition",
    keywords: ["publish", "submit", "approve", "review", "move to", "transition", "next stage"]
  },
  {
    intent: "quality",
    keywords: ["quality", "improve", "better", "caption", "title", "copy", "polish"]
  },
  {
    intent: "status",
    keywords: ["status", "state", "where am i", "what stage", "current stage", "what is this in"]
  },
  {
    intent: "next_steps",
    keywords: ["what should i do", "next step", "what next", "how do i proceed", "how to proceed"]
  }
];

const FACTUAL_INTENTS: ReadonlySet<AskAIIntent> = new Set([
  "identity",
  "people",
  "timeline",
  "lookup",
]);

export function normalizePrompt(prompt?: string): string {
  if (typeof prompt !== "string") {
    return DEFAULT_ASK_AI_PROMPT;
  }

  const trimmed = prompt.trim();
  if (!trimmed) {
    return DEFAULT_ASK_AI_PROMPT;
  }

  return trimmed.length > 500 ? trimmed.slice(0, 500) : trimmed;
}

export function parsePromptIntent(prompt: string): AskAIIntent {
  const normalizedPrompt = prompt.toLowerCase();

  for (const intentConfig of INTENT_KEYWORDS) {
    if (intentConfig.keywords.some((keyword) => normalizedPrompt.includes(keyword))) {
      return intentConfig.intent;
    }
  }

  return "general";
}

export function routePrompt(input: PromptRoutingInput): PromptRoutingResult {
  const prompt = normalizePrompt(input.prompt);
  const intent = parsePromptIntent(prompt);

  // Factual intents read strictly from grounded facts to avoid hallucination.
  if (FACTUAL_INTENTS.has(intent)) {
    const factualAnswer = buildFactualAnswer(intent, input);
    if (factualAnswer) {
      return {
        prompt,
        intent,
        answer: factualAnswer,
        nextSteps: [],
      };
    }
    // If facts are unavailable, fall through to workflow-style answer.
  }

  const answer = buildAnswer(intent, input);
  const nextSteps = buildIntentAwareNextSteps(intent, input);

  return {
    prompt,
    intent,
    answer,
    nextSteps
  };
}

/**
 * Build a factual answer strictly from the grounded FactContext.
 * Returns null when the intent isn't covered by the current facts
 * (caller falls back to workflow-style answer).
 */
function buildFactualAnswer(
  intent: AskAIIntent,
  input: PromptRoutingInput
): string | null {
  const facts = input.context.facts;
  if (!facts) return null;
  const tz = input.context.userTimezone ?? null;

  if (facts.kind === "blog") {
    switch (intent) {
      case "identity": {
        if (!facts.title) {
          return "I don’t have a title on record for this blog.";
        }
        if (facts.site) {
          return `This blog is “${facts.title}” on ${facts.site}.`;
        }
        return `This blog is “${facts.title}”.`;
      }
      case "people": {
        const parts: string[] = [];
        const writingDone = facts.writerStatus === "completed";
        const published = facts.workflowStage === "published";
        if (facts.writerName) {
          parts.push(writingDone ? `${facts.writerName} wrote it` : `${facts.writerName} is the writer`);
        } else if (facts.writerUnavailable) {
          parts.push("a writer is assigned (name isn’t available to you)");
        }
        if (facts.publisherName) {
          parts.push(
            published ? `${facts.publisherName} handled publishing` : `${facts.publisherName} is the publisher`
          );
        } else if (facts.publisherUnavailable) {
          parts.push("a publisher is assigned (name isn’t available to you)");
        } else if (parts.length > 0 && !published && writingDone) {
          parts.push("no publisher is assigned yet");
        }
        if (parts.length === 0) {
          return "I don’t know who’s assigned on this blog yet.";
        }
        return `${parts.join(" and ")}.${actingNowSentence(facts)}`;
      }
      case "timeline": {
        const bits: string[] = [];
        if (facts.createdAt) {
          bits.push(`drafted ${humanizeDateOnly(facts.createdAt, tz)}`);
        }
        // Prefer the authoritative publish event (actualPublishedAt) over the
        // cosmetic display date. If the two clearly differ, mention both so
        // the user knows the displayed date was backdated/adjusted.
        // Only a published blog has a publish date; the display date is
        // pre-filled with the schedule on the rest.
        const isPublished = facts.workflowStage
          ? facts.workflowStage === "published"
          : !!facts.actualPublishedAt;
        const actualLabel = isPublished ? facts.actualPublishedAt : undefined;
        const displayLabel = isPublished ? facts.displayPublishedDate : undefined;
        const actualDay = actualLabel ? actualLabel.slice(0, 10) : undefined;
        const displayDay = displayLabel ? displayLabel.slice(0, 10) : undefined;
        if (actualLabel) {
          if (displayDay && displayDay !== actualDay) {
            bits.push(
              `published ${humanizeDateOnly(actualLabel, tz)} (shown as ${humanizeDateOnly(
                displayLabel,
                tz
              )})`
            );
          } else {
            bits.push(`published ${humanizeDateOnly(actualLabel, tz)}`);
          }
        } else if (displayLabel && isPublished) {
          bits.push(`published ${humanizeDateOnly(displayLabel, tz)}`);
        }
        if (typeof facts.timeToPublishDays === "number") {
          bits.push(
            `took ${humanizeDuration(facts.timeToPublishDays)} from draft to publish`
          );
        } else if (facts.scheduledPublishDate && !isPublished) {
          bits.push(
            `scheduled for ${humanizeDateOnly(facts.scheduledPublishDate, tz)}`
          );
        }
        if (bits.length === 0) {
          return "I don’t have enough timeline info for this blog.";
        }
        const sentence = bits.join(", ");
        const late = isPublished
          ? ""
          : ` ${scheduleSentence(facts.scheduledPublishDate, tz, "blog")}`;
        return `${sentence[0].toUpperCase()}${sentence.slice(1)}.${late}`.trimEnd();
      }
      case "lookup": {
        const lower = (input.prompt ?? "").toLowerCase();
        const wantsDoc = /google doc|docs? link|draft doc|draft link/.test(lower);
        const wantsLive = /live|published/.test(lower);
        const hasDoc = !!facts.googleDocUrl;
        const hasLive = !!facts.liveUrl;

        if (wantsDoc && wantsLive) {
          if (hasDoc && hasLive) return `Sure — Google Doc: ${facts.googleDocUrl}. Live link: ${facts.liveUrl}.`;
          if (hasDoc) return `Here’s the Google Doc: ${facts.googleDocUrl}. No live link saved on this one yet.`;
          if (hasLive) return `I don’t see a Google Doc on file, but the live link is ${facts.liveUrl}.`;
          return `I don’t have a Google Doc or live link saved for this blog yet.`;
        }
        if (wantsDoc) {
          return hasDoc
            ? `Here’s the Google Doc: ${facts.googleDocUrl}.`
            : `No Google Doc link saved on this blog yet.`;
        }
        if (wantsLive) {
          return hasLive
            ? `Live link: ${facts.liveUrl}.`
            : `No live link on this one — it either hasn’t been published or the URL isn’t on file.`;
        }
        const parts: string[] = [];
        if (hasDoc) parts.push(`Google Doc: ${facts.googleDocUrl}`);
        if (hasLive) parts.push(`live link: ${facts.liveUrl}`);
        if (parts.length === 0) return `I don’t have any links saved for this blog yet.`;
        return `Here’s what I have — ${parts.join(" · ")}.`;
      }
      default:
        return null;
    }
  }

  if (facts.kind === "social_post") {
    switch (intent) {
      case "identity": {
        const kindLabel = facts.type
          ? `${humanizeField(facts.type)} social post`.trim()
          : "social post";
        const productLabel = facts.product ? ` for ${humanizeField(facts.product)}` : "";
        if (facts.title) {
          return `This is the ${kindLabel}${productLabel} titled “${facts.title}”.`;
        }
        return `This is a ${kindLabel}${productLabel}.`;
      }
      case "people": {
        const parts: string[] = [];
        if (facts.creatorName) {
          parts.push(`${facts.creatorName} created it`);
        } else if (facts.creatorUnavailable) {
          parts.push("a creator is assigned (name isn’t available to you)");
        }
        if (facts.reviewerName) {
          parts.push(`${facts.reviewerName} is the reviewer`);
        } else if (facts.reviewerUnavailable) {
          parts.push("a reviewer is assigned (name isn’t available to you)");
        }
        if (facts.assignedToName) {
          parts.push(`currently assigned to ${facts.assignedToName}`);
        } else if (facts.assignedToUnavailable) {
          parts.push("currently assigned to someone whose name isn’t available to you");
        }
        if (parts.length > 0) {
          return `${parts.join(", ")}.`;
        }
        return "I don’t know who’s working on this post yet.";
      }
      case "timeline": {
        const bits: string[] = [];
        if (facts.createdAt) {
          bits.push(`created ${humanizeDateOnly(facts.createdAt, tz)}`);
        }
        if (facts.scheduledDate) {
          bits.push(`scheduled for ${humanizeDateOnly(facts.scheduledDate, tz)}`);
        }
        if (facts.status === "published" && facts.updatedAt) {
          bits.push(`last updated ${humanizeDateOnly(facts.updatedAt, tz)}`);
        }
        if (bits.length === 0) {
          return "I don’t have enough timeline info for this social post.";
        }
        const sentence = bits.join(", ");
        const note =
          facts.status === "published"
            ? ""
            : facts.status === "awaiting_live_link"
              ? " It has been posted; it only needs its live link."
              : ` ${scheduleSentence(facts.scheduledDate, tz, "post")}`;
        return `${sentence[0].toUpperCase()}${sentence.slice(1)}.${note}`.trimEnd();
      }
      case "lookup": {
        const lower = (input.prompt ?? "").toLowerCase();
        const wantsCanva = /canva/.test(lower);
        const wantsLive = /live|published/.test(lower);
        const hasCanva = !!facts.canvaUrl;
        const liveLinks = facts.liveLinks ?? [];
        const hasLive = liveLinks.length > 0;

        if (wantsCanva && !wantsLive) {
          return hasCanva ? `Canva: ${facts.canvaUrl}.` : `No Canva link saved on this post yet.`;
        }
        if (wantsLive && !wantsCanva) {
          return hasLive
            ? `Live link${liveLinks.length > 1 ? "s" : ""}: ${liveLinks.join(", ")}.`
            : `No live links on this post yet — it’s still pre-publish.`;
        }
        const parts: string[] = [];
        if (hasCanva) parts.push(`Canva: ${facts.canvaUrl}`);
        if (hasLive) parts.push(`live: ${liveLinks.join(", ")}`);
        if (parts.length === 0) return `I don’t have any links saved for this post yet.`;
        return `Here’s what I’ve got — ${parts.join(" · ")}.`;
      }
      default:
        return null;
    }
  }

  if (facts.kind === "idea") {
    switch (intent) {
      case "identity": {
        if (!facts.title) {
          return "I don’t have a title on record for this idea.";
        }
        if (facts.site) {
          return `This idea is “${facts.title}” (site: ${facts.site}).`;
        }
        return `This idea is “${facts.title}”.`;
      }
      case "people": {
        if (facts.creatorName) {
          return `${facts.creatorName} submitted this idea.`;
        }
        if (facts.creatorUnavailable) {
          return "Someone submitted this idea, but the name isn’t available to you.";
        }
        return "I don’t know who submitted this idea.";
      }
      case "timeline": {
        const bits: string[] = [];
        if (facts.createdAt) {
          bits.push(`submitted ${humanizeDateOnly(facts.createdAt, tz)}`);
        }
        if (facts.isConverted) {
          bits.push("and has been converted to a blog");
        }
        if (bits.length === 0) {
          return "I don’t have enough timeline info for this idea.";
        }
        const sentence = bits.join(" ");
        return `${sentence[0].toUpperCase()}${sentence.slice(1)}.`;
      }
      case "lookup": {
        if (facts.convertedBlogId) {
          return `This idea was converted into a blog — open that blog to grab its Google Doc or live link.`;
        }
        return `No links on this one yet — it’s still an idea, so nothing’s been drafted or published.`;
      }
      default:
        return null;
    }
  }

  return null;
}

/** " Right now it's with Ali (writer)." — empty when nobody acts or nobody is named. */
function actingNowSentence(facts: Parameters<typeof getActingParty>[0]): string {
  const party = getActingParty(facts);
  if (!party) return "";
  if (party.name) return ` Right now it’s with ${party.name} (${party.role.toLowerCase()}).`;
  return party.role === "Reviewer" ? " Right now it’s waiting on a reviewer." : "";
}

/** "It isn't published yet, and that date was 3 days ago, so it's late." */
function scheduleSentence(
  scheduled: string | undefined,
  timezone: string | null,
  noun: "blog" | "post"
): string {
  if (!scheduled) return `It has no scheduled date yet.`;
  const days = daysBeforeToday(scheduled, todayInTimezone(timezone ?? "America/New_York"));
  if (days === null) return "";
  const unit = (n: number) => `${n} day${n === 1 ? "" : "s"}`;
  if (days > 0) return `It isn’t published yet and that date was ${unit(days)} ago, so it’s late.`;
  if (days === 0) return `That’s today, and the ${noun} isn’t published yet.`;
  return `That’s in ${unit(-days)}, so it isn’t late.`;
}

function buildAnswer(intent: AskAIIntent, input: PromptRoutingInput): string {
  const statusLabel = humanizeStatus(input.context.currentStatus);
  const criticalBlockers = input.blockers.filter((blocker) => blocker.severity === "critical");
  const missingFields = getMissingFields(input.blockers);
  // What the page lists under "Required to move forward".
  const nextStage = input.context.nextAllowedStages[0];
  const missingForNext = getMissingFieldsForNextStage(input.context);
  const missingForNextText = humanizeFieldList(missingForNext);

  switch (intent) {
    case "blockers":
      if (criticalBlockers.length === 0) {
        if (nextStage && missingForNext.length > 0) {
          return `Nothing is wrong in ${statusLabel}, but you can’t move on to ${humanizeStatus(nextStage)} until the ${missingForNextText} ${missingForNext.length > 1 ? "are" : "is"} added.`;
        }
        return `You’re in ${statusLabel} with nothing blocking you right now.`;
      }

      return `You’re stuck in ${statusLabel}. The main thing holding you up: ${criticalBlockers
        .slice(0, 2)
        .map((blocker) => humanizeBlockerMessage(blocker.message, blocker.field))
        .join(" and ")}.`;
    case "requirements":
      const stillMissing = [...new Set([...missingFields, ...missingForNext])];
      if (stillMissing.length === 0) {
        return `Nothing missing — the next move from ${statusLabel} is ready to go.`;
      }

      return `Before you can move on from ${statusLabel}, finish the ${humanizeFieldList(stillMissing)}.`;
    case "ownership":
      if (input.context.userRole === "admin") {
        return `As an admin, you can guide or unblock this record even when you aren’t the current assignee.`;
      }

      if (input.context.userIsOwner) {
        return `You’re the one on this — once the checklist is satisfied, you can move it forward.`;
      }

      return `You’re not the assignee right now, so the next transition has to come from whoever owns it.`;
    case "transition": {
      if (!nextStage) {
        return `This one’s already at ${statusLabel} — it’s the final stage, there’s nothing further to move to.`;
      }

      if (criticalBlockers.length > 0) {
        return `You can’t move to ${humanizeStatus(nextStage)} yet — a couple of requirements still need to be wrapped up.`;
      }

      if (missingForNext.length > 0) {
        return `You can’t move to ${humanizeStatus(nextStage)} yet — the ${missingForNextText} ${missingForNext.length > 1 ? "are" : "is"} still missing.`;
      }

      return `You’re good to move from ${statusLabel} to ${humanizeStatus(nextStage)}.`;
    }
    case "quality":
      if (input.qualityIssues.length === 0) {
        return `Quality looks good — no warnings on this one.`;
      }

      return `A couple of quality things to tighten up: ${input.qualityIssues
        .slice(0, 2)
        .map((issue) => issue.message)
        .join(" and ")}.`;
    case "lookup":
      // Reached only when grounded facts aren’t loaded; keep it conversational.
      return `I don’t have the record details loaded yet, so I can’t pull up that link right now. Try refreshing the page so the latest data is available.`;
    case "status":
      return `You’re in ${statusLabel}. ${
        input.canProceed ? "Ready to move to the next step." : "A few things still need to be finished first."
      }`;
    case "next_steps":
    case "general":
    default:
      if (input.canProceed) {
        return `You’re in ${statusLabel} and clear to move forward — just take the next action.`;
      }

      if (criticalBlockers.length === 0 && nextStage && missingForNext.length > 0) {
        return `You’re in ${statusLabel}. To move on to ${humanizeStatus(nextStage)}, finish the ${missingForNextText}.`;
      }

      return `You’re in ${statusLabel}. Clear the blockers below and you’ll be ready for the next step.`;
  }
}

/**
 * Humanize a blocker message when it is a raw field-required string.
 * Leaves custom human-written messages (ownership, permission) as-is.
 */
function humanizeBlockerMessage(message: string | undefined, field: string | undefined): string {
  if (message && /is required$/i.test(message) && field) {
    return `${humanizeField(field)} is still missing`;
  }
  return message || "a workflow requirement";
}

function buildIntentAwareNextSteps(intent: AskAIIntent, input: PromptRoutingInput): string[] {
  const missingFields = getMissingFields(input.blockers);
  const qualitySteps = input.qualityIssues.map((issue) => issue.message);

  if (intent === "requirements" && missingFields.length > 0) {
    return dedupeSteps([
      ...missingFields.map((field) => `Add the ${humanizeField(field)}.`),
      ...input.deterministicNextSteps
    ]);
  }

  if (intent === "quality" && qualitySteps.length > 0) {
    return dedupeSteps([
      ...qualitySteps,
      ...input.deterministicNextSteps
    ]);
  }

  if (intent === "status") {
    const nextStage = input.context.nextAllowedStages[0];
    return dedupeSteps([
      `You’re currently in ${humanizeStatus(input.context.currentStatus)}.`,
      nextStage
        ? `Next up: ${humanizeStatus(nextStage)}.`
        : "This is the final stage — nothing further to move to.",
      ...input.deterministicNextSteps
    ]);
  }

  if (intent === "ownership" && !input.context.userIsOwner && input.context.userRole !== "admin") {
    return dedupeSteps([
      "Ask the current assignee to take the next step, or request reassignment.",
      ...input.deterministicNextSteps
    ]);
  }

  if (
    intent === "blockers" &&
    input.blockers.length === 0 &&
    getMissingFieldsForNextStage(input.context).length === 0
  ) {
    return dedupeSteps([
      "Nothing’s in the way — go ahead with the next move.",
      ...input.deterministicNextSteps
    ]);
  }

  return dedupeSteps(input.deterministicNextSteps);
}

function getMissingFields(blockers: Blocker[]): string[] {
  return blockers
    .filter((blocker) => blocker.type === "missing_field" && blocker.field)
    .map((blocker) => blocker.field as string);
}

function dedupeSteps(steps: string[]): string[] {
  const cleanSteps = steps
    .map((step) => step.trim())
    .filter(Boolean);

  return [...new Set(cleanSteps)].slice(0, 5);
}
