// Pure message-building logic for the Slack notify edge function.
// Runs in Deno (edge function) and Node (scripts/slack-contract-lint.mjs).
// No Deno.env or network I/O here — accept all config as parameters.

export const DEFAULT_APP_URL = "https://sighthound-content-ops.vercel.app";
export const MAX_COMMENT_BODY_LENGTH = 3000;

export const EVENT_CONTENT_TYPE = {
  blog_created: "Blog",
  blog_comment_created: "Blog",
  writer_assigned: "Blog",
  writer_completed: "Blog",
  ready_to_publish: "Blog",
  published: "Blog",
  blog_publish_overdue: "Blog",
  social_post_created: "Social",
  social_comment_created: "Social",
  social_submitted_for_review: "Social",
  social_changes_requested: "Social",
  social_creative_approved: "Social",
  social_ready_to_publish: "Social",
  social_awaiting_live_link: "Social",
  social_published: "Social",
  social_live_link_reminder: "Social",
  social_review_overdue: "Social",
  social_publish_overdue: "Social",
  blogs_bulk_updated: "Blog",
  publisher_assigned: "Blog",
  writer_submitted: "Blog",
  writer_changes_requested: "Blog",
  publisher_review: "Blog",
  social_assigned: "Social",
  overdue_digest: "Relay",
};

export const EVENT_ACTION = {
  blog_created: "Created - draft is ready for work",
  blog_comment_created: "New comment",
  writer_assigned: "Assigned - work can start",
  writer_completed: "Writing complete - awaiting publishing review",
  ready_to_publish: "Ready to publish - awaiting publishing action",
  published: "Published",
  blog_publish_overdue: "Publish overdue - immediate action required",
  social_post_created: "Created - draft is ready for work",
  social_comment_created: "New comment",
  social_submitted_for_review: "Submitted for review - awaiting editorial approval",
  social_changes_requested: "Changes requested - awaiting revision",
  social_creative_approved: "Creative approved - awaiting next action",
  social_ready_to_publish: "Ready to publish - awaiting execution",
  social_awaiting_live_link: "Awaiting live link - awaiting submission",
  social_published: "Published",
  social_live_link_reminder: "Live link reminder - awaiting submission",
  social_review_overdue: "Review overdue - immediate action required",
  social_publish_overdue: "Publish overdue - immediate action required",
  blogs_bulk_updated: "Bulk update",
  publisher_assigned: "Publisher assigned - publishing is yours",
  writer_submitted: "Draft submitted - awaiting review",
  writer_changes_requested: "Revision requested - awaiting the writer",
  publisher_review: "Publishing submitted - awaiting approval",
  social_assigned: "Assigned - awaiting you",
  overdue_digest: "Waiting past due",
};

// One message for a bulk edit: lists the blogs and links to the Blogs list.
export const BULK_EVENT_TYPES = new Set(["blogs_bulk_updated", "overdue_digest"]);
export const MAX_BULK_TITLES = 10;

export function buildBulkItemLines(itemTitles, maxItems = MAX_BULK_TITLES) {
  if (!Array.isArray(itemTitles)) return [];
  const titles = itemTitles
    .filter((title) => typeof title === "string" && title.trim().length > 0)
    .map((title) => `\u2022 ${escapeHeaderTitle(title.trim())}`);
  if (titles.length <= maxItems) return titles;
  return [...titles.slice(0, maxItems), `\u2026and ${titles.length - maxItems} more`];
}

export const ROLE_LABELS = new Set([
  "writer",
  "publisher",
  "editor",
  "social editor",
  "admin",
]);

export const COMMENT_EVENT_TYPES = new Set([
  "blog_comment_created",
  "social_comment_created",
]);

export function isKnownEventType(eventType) {
  return (
    typeof eventType === "string" &&
    Object.prototype.hasOwnProperty.call(EVENT_CONTENT_TYPE, eventType) &&
    Object.prototype.hasOwnProperty.call(EVENT_ACTION, eventType)
  );
}

export function normalizeAppUrl(value) {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  return trimmed.replace(/\/$/, "");
}

export function resolveAppUrl({ appUrl, fallbackAppUrl } = {}) {
  return (
    normalizeAppUrl(appUrl) ??
    normalizeAppUrl(fallbackAppUrl) ??
    DEFAULT_APP_URL
  );
}

export function normalizeName(value) {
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

export function resolveAssignedTo(payload) {
  const names = Array.isArray(payload.targetUserNames)
    ? payload.targetUserNames
        .map((name) => normalizeName(name))
        .filter((name) => Boolean(name))
    : [];
  if (names.length > 0) {
    // Case-insensitive dedupe that preserves the first-seen casing.
    const seen = new Set();
    const deduped = [];
    for (const name of names) {
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      deduped.push(name);
    }
    return deduped.join(", ");
  }
  return normalizeName(payload.targetUserName) ?? "Team";
}

export function normalizeCommentBody(value, maxLength = MAX_COMMENT_BODY_LENGTH) {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.replace(/\r\n?/g, "\n").trim();
  if (!normalized) {
    return null;
  }
  const mentionSafe = normalized
    .replace(/@(?=(here|channel|everyone)\b)/gi, "@\u200B")
    .replace(/<@/g, "<@\u200B")
    .replace(/<!/g, "<!\u200B");
  if (mentionSafe.length <= maxLength) {
    return mentionSafe;
  }
  return `${mentionSafe.slice(0, maxLength - 3)}...`;
}

export function buildDeepLink(payload, appUrl) {
  if (payload.eventType === "overdue_digest") {
    return `${appUrl}/tasks`;
  }
  if (BULK_EVENT_TYPES.has(payload.eventType)) {
    return `${appUrl}/blogs`;
  }
  if (payload.socialPostId) {
    return `${appUrl}/social-posts/${payload.socialPostId}`;
  }
  if (payload.blogId) {
    return `${appUrl}/blogs/${payload.blogId}`;
  }
  return null;
}

// Events that should surface a "Submit link" CTA — the worker's next action
// is to paste the published link, not to open the record generically.
const SUBMIT_LINK_EVENT_TYPES = new Set([
  "social_awaiting_live_link",
  "social_live_link_reminder",
]);

// Events that warrant an `[URGENT]` prefix in the header so readers scanning
// a busy channel can triage at a glance.
export const OVERDUE_EVENT_TYPES = new Set([
  "blog_publish_overdue",
  "social_review_overdue",
  "social_publish_overdue",
]);

// Per-event CTA label mapping. Used as the `|[label]>` tail in Slack link
// syntax so each notification communicates its specific next action instead
// of a generic "Open". The label is bracket-wrapped to read as a button.
export function ctaLabelFor(eventType) {
  if (COMMENT_EVENT_TYPES.has(eventType)) return "Open thread";
  if (SUBMIT_LINK_EVENT_TYPES.has(eventType)) return "Submit link";
  if (eventType === "overdue_digest") return "Open tasks";
  if (BULK_EVENT_TYPES.has(eventType)) return "Open blogs";
  if (typeof eventType === "string" && eventType.startsWith("social_")) {
    return "Open post";
  }
  return "Open blog";
}

export function buildOpenLinkLine(eventType, deepLink) {
  if (!deepLink) return null;
  const label = ctaLabelFor(eventType);
  // Slack link syntax `<URL|label>`. The visible clickable text is the
  // `|label` tail — we bracket-wrap it (`[Open blog]`) so it visually reads
  // as a button, matching the rest of the tag-style UI in the notification.
  return `<${deepLink}|[${label}]>`;
}

// Normalize "Action" text by upgrading ASCII hyphens used as sentence
// separators (" - ") to typographic em-dashes (" — ") for polish. Leaves
// intra-word hyphens (e.g. "pre-publish") untouched.
export function normalizeActionText(action) {
  if (typeof action !== "string") return "";
  return action.replace(/\s-\s/g, " \u2014 ");
}

// Decide how to render the assignment line. Handles 5 cases:
//   - both known + same user  →  "By {actor}"          (self-assignment)
//   - both known + different  →  "Assigned to: {t} · By: {a}"
//   - only actor known        →  "By {actor}"
//   - only target known       →  "Assigned to: {target}"
//   - neither known           →  "By Team"
export function buildAssignmentLine(assignedTo, assignedBy) {
  const actorKnown = typeof assignedBy === "string" && assignedBy !== "Team";
  const targetKnown = typeof assignedTo === "string" && assignedTo !== "Team";
  if (!actorKnown && !targetKnown) return "By Team";
  if (actorKnown && !targetKnown) return `By ${assignedBy}`;
  if (!actorKnown && targetKnown) return `Assigned to: ${assignedTo}`;
  if (assignedTo === assignedBy) return `By ${assignedBy}`;
  return `Assigned to: ${assignedTo} \u00b7 By: ${assignedBy}`;
}

// Render a comment body as Slack blockquote lines (each line prefixed with
// "> "). Returns the fallback string for empty/missing bodies.
export function blockquoteCommentBody(body) {
  if (typeof body !== "string" || body.trim().length === 0) {
    return "> (No comment text)";
  }
  return body
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
}

export function normalizeTitle(title) {
  if (typeof title !== "string") return "";
  return title.trim();
}

// Slack interprets raw `<` / `>` as link or mention delimiters. Escape them
// in the header only — comment bodies keep their formatting via mention-safe
// normalization in normalizeCommentBody().
export function escapeHeaderTitle(title) {
  if (typeof title !== "string") return "";
  return title.replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function canonicalizeSite(site) {
  if (typeof site !== "string") return "SH";
  const normalized = site.trim().toLowerCase();
  if (!normalized) return "SH";
  if (
    normalized === "sh" ||
    normalized === "sighthound" ||
    normalized === "sighthound.com"
  ) {
    return "SH";
  }
  if (
    normalized === "red" ||
    normalized === "redactor" ||
    normalized === "redactor.com"
  ) {
    return "RED";
  }
  // Unknown values (e.g. social post `product` slugs like "general_company",
  // "platform", "edge_vision") must not leak into the header. Default to SH
  // so the notification is readable; callers that want RED must pass a known
  // canonical form.
  return "SH";
}

export function buildMessage(payload, options = {}) {
  // Never take the link base from the payload: it would let a caller point
  // the button anywhere.
  const appUrl = resolveAppUrl({ fallbackAppUrl: options.fallbackAppUrl });
  const deepLink = buildDeepLink(payload, appUrl);

  const contentType = EVENT_CONTENT_TYPE[payload.eventType];
  const action = EVENT_ACTION[payload.eventType];
  const assignedBy = escapeHeaderTitle(normalizeName(payload.actorName) ?? "Team");
  const isCommentEvent = COMMENT_EVENT_TYPES.has(payload.eventType);
  const isOverdueEvent = OVERDUE_EVENT_TYPES.has(payload.eventType);

  const title = escapeHeaderTitle(normalizeTitle(payload.title));
  // Prefer the linked blog's site when callers provide it. Social post
  // callers historically leaked `product` slugs (e.g. "general_company",
  // "edge_vision") into the raw `site` field; when the emitter has
  // resolved the associated blog's site, that value is authoritative.
  // canonicalizeSite still runs so the SH/RED canonical form is enforced
  // and any remaining unknown value falls back to "SH".
  const rawSite =
    typeof payload.associatedBlogSite === "string" &&
    payload.associatedBlogSite.trim().length > 0
      ? payload.associatedBlogSite
      : payload.site;
  const site = canonicalizeSite(rawSite);
  // New header shape: `[URGENT]? [Type] [Site] *Title*` — bracketed tags
  // read as pills, `*Title*` uses Slack mrkdwn bold. Overdue events lead
  // with `[URGENT]` so readers can triage in a busy channel.
  const urgentPrefix = isOverdueEvent ? "[URGENT] " : "";
  const headerLine = `${urgentPrefix}[${contentType}] [${site}] *${title}*`;
  // Drop the "Action:" prefix — the second line IS the action.
  const actionLine = normalizeActionText(action);
  const openLine = buildOpenLinkLine(payload.eventType, deepLink);

  if (isCommentEvent) {
    // Merge actor into the action line: "New comment — By Haris".
    const commentActionLine = `${actionLine} \u2014 By ${assignedBy}`;
    const commentBody = normalizeCommentBody(payload.commentBody);
    const quotedBody = blockquoteCommentBody(
      commentBody ? escapeHeaderTitle(commentBody) : commentBody
    );
    const parts = [headerLine, commentActionLine];
    if (!payload.hideCommentBody) parts.push(quotedBody);
    if (openLine) parts.push(openLine);
    // Inside a thread the card above already names the item.
    return parts.slice(options.inThread ? 1 : 0).join("\n");
  }

  const assignedTo = escapeHeaderTitle(resolveAssignedTo(payload));
  const assignmentLine = buildAssignmentLine(assignedTo, assignedBy);

  const parts =
    payload.eventType === "overdue_digest"
      ? [headerLine, actionLine]
      : [headerLine, actionLine, assignmentLine];
  if (BULK_EVENT_TYPES.has(payload.eventType)) {
    const change = normalizeTitle(payload.changeSummary);
    if (change) parts[1] = `${actionLine} \u2014 ${escapeHeaderTitle(change)}`;
    parts.push(...buildBulkItemLines(payload.itemTitles));
  }
  const note = normalizeCommentBody(payload.note, 500);
  if (note) parts.push(blockquoteCommentBody(escapeHeaderTitle(note)));
  if (openLine) parts.push(openLine);
  return parts.slice(options.inThread ? 1 : 0).join("\n");
}

function formatDay(value) {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleDateString("en-US", {
        timeZone: "UTC",
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      });
}

export function buildRemovedCard(payload) {
  return `~${escapeHeaderTitle(normalizeTitle(payload.title))}~\nThis item was deleted.`;
}

// The thread's first message: what the item is, who is on it, when it is due.
export function buildCard(payload, options = {}) {
  const card = payload.card;
  const clean = (value) => escapeHeaderTitle(normalizeTitle(value));
  const appUrl = resolveAppUrl({ fallbackAppUrl: options.fallbackAppUrl });
  const isSocial = Boolean(payload.socialPostId);
  const kind = isSocial
    ? ["Social post", clean(card.product), (card.platforms ?? []).map(clean).join(", ")]
    : ["Blog", canonicalizeSite(payload.site) === "RED" ? "Redactor" : "Sighthound"];
  const people = (card.people ?? [])
    .map(([role, name]) => `${clean(role)}: ${clean(name)}`)
    .join("  \u00b7  ");
  const openLine = buildOpenLinkLine(
    isSocial ? "social_post_created" : "blog_created",
    buildDeepLink(payload, appUrl)
  );
  return [
    `*${clean(payload.title)}*`,
    kind.filter(Boolean).join("  \u00b7  "),
    `Status: *${clean(card.status)}*`,
    people,
    `Publish date: ${(card.date && formatDay(card.date)) || "Not scheduled"}`,
    openLine,
  ]
    .filter(Boolean)
    .join("\n");
}

export const SLACK_DELIVERY_FLAGS = Object.freeze({
  unfurl_links: false,
  unfurl_media: false,
});
