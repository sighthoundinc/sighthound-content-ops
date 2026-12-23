# SPECIFICATION.md

## 1) Product scope
Content Relay manages two content pipelines:
- Blogs
- Social Posts

The product goal is predictable stage-based execution with explicit ownership and required-field validation before each transition.

## 2) Shared workflow model
### Concepts
- **Stage**: current workflow state
- **Gate**: required condition for transition
- **Handoff**: owner change from one function to another
- **Terminal stage**: complete; no further transitions expected

### Ownership contract
- Work stages are execution-owner actions.
- Review stages are reviewer actions.
- Terminal stages have no active owner.

## 3) Social post status contract
### Canonical statuses
1. `draft`
2. `in_review`
3. `changes_requested`
4. `creative_approved`
5. `ready_to_publish`
6. `awaiting_live_link`
7. `published` (terminal)

### Allowed transitions
- `draft` → `in_review`
- `in_review` → `creative_approved`
- `in_review` → `changes_requested`
- `changes_requested` → `in_review`
- `creative_approved` → `ready_to_publish`
- `ready_to_publish` → `awaiting_live_link`
- `ready_to_publish` → `changes_requested`
- `awaiting_live_link` → `published`
- `awaiting_live_link` → `changes_requested`

### Centralized UI mapping contract
- `src/lib/status.ts` social workflow display mappings must remain sourced from `src/lib/social-post-workflow.ts`:
  - `SOCIAL_POST_STATUS_LABELS`
  - `SOCIAL_POST_NEXT_ACTION_LABELS`
  - `SOCIAL_POST_ALLOWED_TRANSITIONS`
- Regression guardrail: `src/lib/social-post-workflow.contract.test.ts`.
- Executable guardrails: `tests/workflow/domain.test.ts` asserts the exported smoke checks and independent transition/owner/preflight expectations. `tests/workflow/handlers.test.ts` calls the real route exports with mocked transport; database-backed behavior remains a separate proof obligation. Run via `npm run test:workflow`.

### Draft creation contract
- New social posts are created in `draft`.
- Required at create: `product`, `type`, `worker_user_id` (assigned owner), `reviewer_user_id`.
- Optional at create: `title`, `platforms`, `scheduled_date`, `associated_blog_id`.
- If `title` is empty at create, API normalizes it to `Untitled social post` to keep create non-blocking.

### Required fields by transition target
Required stored/merged values are checked against the existing request field schemas as well as emptiness. Invalid enums, malformed URLs/dates, and incorrect value types block advancement; valid request updates can repair invalid stored values in editable stages.
| Target status | Required fields |
|---|---|
| `in_review` | `product`, `type`, `canva_url` |
| `creative_approved` | `product`, `type`, `canva_url`, `platforms`, `caption`, `scheduled_date` |
| `ready_to_publish` | `product`, `type`, `canva_url`, `platforms`, `caption`, `scheduled_date` |
| `awaiting_live_link` | `product`, `type`, `canva_url`, `platforms`, `caption`, `scheduled_date` |
| `published` | all above + at least one valid live link |

### Rollback and lock rules
- Stale saves (social posts): the detail page and the list panel save the brief with `.eq("updated_at", loaded value)` and treat no row as a conflict (autosave stops until reload; typed text stays). `POST /api/social-posts/[id]/transition` accepts `expected_updated_at` and returns 409 on a mismatch, and returns the row's `updated_at`, which the page stores (never the browser clock).
- "Complete Required Fields" / "Save Changes" lists the fields of the next stage (`creative_approved` / `ready_to_publish`), including the Canva link.
- The transition API uses service-only `apply_social_post_transition` (migration `20260908140000`), passing the exact fetched `updated_at`, source/target statuses, authenticated actor, normalized reason, and validated brief changes. The RPC locks/rechecks the record and atomically writes status, derived owner, and history. Event emission skips duplicate history. Response remains `{ success: true, post: { id, status } }`.
- RPC stale versions/deadlocks map to 409, missing records to 404, authorization failures to 403, and known constraint/input failures to 400; unexpected failures use a safe 500 message. Optional notification exceptions do not change a committed success response.
- Migrations `20260908134500` and `20260908135000` restrict privileged social RPCs to service role, enforce execution brief locks on combined updates, and validate stored platform/URL pairs at publication and after link mutations. Link writes acquire parent-row locks in ID order to serialize against publication. No existing content is backfilled.
- SQL live-link validation accepts HTTPS supported-platform hosts/subdomains, optional standard port 443, and a non-root path; it rejects whitespace and credentials. Validation is syntactic, not proof of public accessibility. Existing published rows with invalid links must have a valid link saved before other edits.
- Transitions reject nonempty `liveLinks` payloads with `400/BAD_REQUEST` before mutation. Save links separately first; the transition route does not create links.
- Nonterminal transition targets require a next owner derived by `getNextAssignment`; missing owners return `400/BAD_REQUEST` before mutation.
- The publishing handler validates stored `platform,url` pairs with `isValidSocialLiveLink`: HTTPS, matching supported platform domain/subdomain, non-root path, no credentials or non-default port. This validates syntax, not remote accessibility. Direct database constraints and concurrent link removal require separate verification.
- Execution-stage rollback to `changes_requested` requires a non-empty reason.
- `published` transition requires at least one valid public live link.
- Execution-stage transition payloads reject all nine brief fields for every actor, including admins: title, product, type, Canva URL/page, caption, platforms, schedule, and associated blog. Rejection applies even when combined with rollback; status-only transitions remain available.
- Full editor autosave/edit controls and drawer save controls mirror this lock. Admins must use the existing reopen endpoint to return to `creative_approved` before editing. Local SQL tests cover persisted handoffs and two publication/link race orderings; HTTP authentication, reassignment races, and browser behavior remain separate verification.

## 4) Blog workflow contract
### Operational sequence
Not Started → Writing in Progress → Awaiting Writing Review → (Needs Revision ↔ Awaiting Writing Review) → Writing Approved → Publishing in Progress → Awaiting Publishing Review → Approved for Publishing → Published

### Canonical status labels
- Writing: `Not Started`, `Writing in Progress`, `Awaiting Writing Review`, `Needs Revision`, `Writing Approved`.
- Publishing: `Not Started`, `Publishing in Progress`, `Awaiting Publishing Review`, `Approved for Publishing`, `Published`.
- Role nouns (`Writer`, `Publisher`, `Reviewer`) are reserved for references to a specific user acting in that role.

### Behavior rules
- `overall_status` is derived by the database (`derive_overall_status`, migration `20261125131000`): publishing completed → `published`; writer `needs_revision` → `needs_revision`; writing completed → `ready_to_publish`; otherwise `writing`. It has no "publishing" value, so once a publisher starts the UI shows "Publishing" via `getBlogStatusLabel()` / `isBlogPublishingUnderway()` (`src/lib/status.ts`), and "Ready to Publish" counts only blogs whose publishing is `not_started`.
- Pipeline board columns: writer `pending_review` and `needs_revision` both sit in Reviewing. A drop on Reviewing sends `pending_review` when the card comes from writing `in_progress`, otherwise `needs_revision`; a drop in the card's own column is ignored. Board, dashboard panel, dashboard bulk edit and calendar all save through `POST /api/blogs/[id]/transition` (client helper `src/lib/blog-transition-client.ts`); only the stage fields that change are sent, so the route's publishing auto-start applies.
- Completion gates in the transition route: moving writing to `completed` needs `google_doc_url` (400) unless the call comes from a Claude-connector write tool (`isMcpToolCall()`, set only by `callRelayRoute` in `src/lib/mcp/tools/writes.ts`; bulk edit and other server callers keep the gate); publishing `completed` needs `live_url` for every caller (400, and a database `23514` on the update is mapped to a 400 too). The production database has `blogs_publisher_complete_requires_live_url` but no writer/Google Doc constraint, so the route is the only enforcement of the Google Doc rule.
- Publishing send-back: `canTransitionPublisherStatus` allows `pending_review → in_progress` for a holder of `request_revision` who is not the publisher; `canEditPublisherWorkflow` includes `request_revision`. The blog page shows `Send Back for Changes`. No new Slack event type, no database change (route writes use the service role).
- Stale saves: the blog page, My Tasks, the dashboard panel, CardBoard and the calendar send `expected_updated_at`; the route answers 409. Bulk edit does not.
- `POST /api/blogs/[id]/transition` refuses a `publisher_status` change other than `not_started`/`completed` while writing is not `completed` (400), instead of letting the database trigger silently reset it.
- Self-review check: when a stage is `pending_review`, the "not the owner" rule uses the stored writer/publisher, not one sent in the same request, so reassign-and-approve in one call is refused (403).
- Optional transition fields: `notify: false` skips that blog's Slack posts (used by bulk edit); `expected_updated_at` makes the route return 409 if the row changed since the caller loaded it. A request that changes only `scheduled_publish_date` / `target_publish_date` is allowed with `calendar_drag_reschedule` as well as `edit_scheduled_publish_date`.
- Bulk edit: `PATCH /api/blogs` `{ blog_ids (1–100), changes: { writer_id?, publisher_id?, writer_status?, publisher_status? } }` runs each blog through the transition route as the caller (via `runAsMcpActor`) with `notify: false`, returns `{ updated: id[], failed: { id, error }[] }` (400 when none updated), and emits one `blogs_bulk_updated` Slack event.
- Writing completion is the handoff trigger into publishing.
- Publishing completion must not bypass writing prerequisites.
- Reviewer checkpoint at `Awaiting Publishing Review` is required before final completion.
- When publishing transitions to `completed`, `actual_published_at` is auto-captured if empty.

## 5) Queue and visibility contract
### My Tasks
- Social responsibility uses the worker/reviewer stage owner for admins and non-admins alike. Admin override permission does not classify someone else's task as required by the admin.
- Mixed list of blog and social work.
- Action-state split:
  - `Required by me`
  - `Waiting on Others`
- `My Tasks` data must be served by `GET /api/tasks/queue` using the same shared task-classification input helper used by summary/snapshot.
- Time groups (`src/lib/task-time-groups.ts`, `getTaskTimeGroup`): each row is placed in exactly one of `overdue` (date before today), `this_week` (today to the end of the week), `next_week`, `later`, `no_date`, from its publish/scheduled date, the user's `profiles.timezone` "today" and `profiles.week_start`. This is a client-side display filter on the rows the queue already returned: the classifier, the queue route and every count elsewhere are unchanged. Group counts sum to the filtered row total. `later` is hidden by default; arriving with a dashboard filter intent shows every group so the list matches the home tile. The choice is not persisted.

### Workspace home summary
- Home standup cards and `My Tasks Snapshot` share the same assignment/action-state classification model.
- Blog counts must account for direct writer/publisher ownership and pending review ownership from `task_assignments`.
- Actionable (`action_required`) ownership is the source for standup card counts, so cards stay in sync with the `Required by me` snapshot group.
- If a user has multiple associations on one blog, candidate selection must prioritize `action_required` before `waiting_on_others`.
- Social summary/snapshot ownership classification must evaluate current assignee ownership (`assigned_to_user_id`) and gracefully fall back to legacy owner columns for compatibility.
- Dashboard social metrics must keep rendering when social ownership columns are unavailable by retrying with the legacy social-owner query shape.
- Summary (`/api/dashboard/summary`), snapshot (`/api/dashboard/tasks-snapshot`), and tasks queue (`/api/tasks/queue`) must fetch assignment/blog/social inputs through one shared server helper to prevent query drift.

### Dashboard
- Cross-content queue with filtering and sorting.
- Overview cards are server-authoritative and loaded from `GET /api/dashboard/overview-metrics`.
- The dashboard page must not derive overview card totals by scanning full table datasets client-side.
- Dashboard aggregate APIs use short-lived per-user response caching (30s TTL) for:
  - `GET /api/dashboard/summary`
  - `GET /api/dashboard/tasks-snapshot`
  - `GET /api/dashboard/overview-metrics`
- `GET /api/dashboard/overview-metrics` computes metric buckets server-side in single-pass reductions (no repeated multi-filter bucket scans).
- Client filtering contract: `/dashboard` and `/social-posts` list search uses short debounced input (standard: `180ms`) before expensive row filtering/sorting.
- Database performance contract for task/query paths:
  - `social_posts(status, assigned_to_user_id, worker_user_id, reviewer_user_id, created_by)`
  - `blogs(is_archived, overall_status, writer_id, publisher_id, scheduled_publish_date)`
  - `task_assignments(assigned_to_user_id, status, blog_id, task_type)`
- Filter UX is Lens-first with compact defaults:
  - default row: `Lens`, `Content Type`, `Status`, `Assigned to`, `Site`
  - Lens options are deterministic and ordered as:
    `All Work` → `Needs My Action` → `Awaiting Review` → `Ready to Publish` → `Awaiting Live Link` → `Published Last 7 Days`
  - Default lens is `All Work`
  - Filter option labels include contextual counts based on current active filters.
  - Optional `Lens shortcuts` let users save and reapply frequently used lenses quickly.
  - advanced filters under `More filters`
- Advanced filters are scope-aware by selected content type:
  - blog advanced controls apply to blog rows only
  - social advanced controls apply to social rows only

### Calendar
- Dashboard "Awaiting Live Link" counts every social post in `awaiting_live_link`, whether or not a link is saved, matching its lens (`overview-metrics`).
- Date-based schedule view for planning and rescheduling.
- Planned ideas: unconverted `blog_ideas` rows with a `planned_date` are a third calendar item type (`{ type: "idea" }`) in Month, Week and Stream (own `IDEAS` row). They render with a dashed outline and an `Idea` label, sort after blogs and social posts, link to `/ideas?focus=<id>`, are not draggable and are excluded from the overview table and ICS/CSV export. Content filter `ideas` ("Planned Ideas") is on by default. `Mine` scope keeps ideas where the user is planned writer or creator; the writer filter matches `planned_writer_id`. A failed ideas query is logged and the calendar still loads.
- Rescheduling (drag in Month/Week, or the side panel) confirms first, warns when the target date is before today, saves through the transition route with `expected_updated_at` (409 on a stale calendar), and offers Undo restoring both previous dates (message duration 5000 ms, the toast maximum; hover pauses it). A 409 shows `Refresh` (reloads calendar data) instead of `Retry`; `postBlogTransition` returns the HTTP status for this. Published blogs cannot be dragged or rescheduled from the side panel. Social posts are not draggable.
- Three view modes are available: `Month` (tile grid), `Week` (expanded tiles), and `Stream` (spreadsheet-style infinite weeks). The `Stream` toggle sits next to Month/Week in the local mode control.
- Stream view (`src/components/calendar-stream.tsx`) renders each week as a compact block: one day-number row + one row per visible site (`SH`, `RED`, optional `SH SOC`, `RED SOC`). Titles render inline in their scheduled day column, click opens the existing detail drawer, and drag-to-reschedule is intentionally disabled in stream.
- Stream view initial range is ±26 weeks around the cursor with `Load earlier` / `Load later` chunks of 13 weeks; past-week prepends preserve the user’s reading position via a distance-from-bottom anchor.
- Keyboard shortcut `S` switches to stream mode; grid arrow/`J`/`K`/`Enter` handling is short-circuited while in stream mode.
- Top section hierarchy contract (two-row design):
  - **Row 1 (Navigation)**: Month label (left) | Navigation cluster with `← Prev`, `Today` (highlighted primary button), `Next →` (center) | `Today · <date>` chip (center-right) | `Month/Week` toggle (right)
  - `Today` button uses distinct indigo styling; `Prev/Next` use lighter neutral styling with directional chevron icons.
  - Month label displays full month name + year when in month mode, empty in week mode.
  - **Row 2 (Filters)**: Neutral labels only: `View` dropdown (my tasks / all tasks), `Blogs`/`Social Posts` content toggles, and `Assigned to` user selector.
  - Legend filters (SH Blog, RED Blog, SH Social, RED Social) and removable filter pills render below the weekday header row to reduce top-of-page layout jumps.
  - Filter-pill container is fully hidden when no pills are active (no placeholder height).
  - Top control rows use individual outer containers with subtle internal separation, avoiding stacked heavy borders.
  - The previous `This Week` summary card is removed, and day-header count badges are not shown in month tiles to reduce clutter.
  - Month tiles in month mode apply a subtle current-week background band for orientation.
  - Calendar event cards show one metadata line by default; additional actor/context details are tooltip-first.
  - Unscheduled zero-count states render as muted single-line messages with minimal chrome.
- Month overview contract:
  - Includes records scheduled in a rolling three-month window (previous month + current month + next month).
  - Uses normalized mixed-content status labels + color mapping in table rows (`In Progress`, `In Review`, `Changes Requested`, `Ready`, `Awaiting Live Link`, `Published`).
  - Uses fixed-width table layout with single-line title truncation + hover tooltip to prevent row-height drift.
  - Unscheduled cards with zero count are non-expandable and show passive empty-state messages.

## 6) Link behavior contract
- `formatDateOnly` validates calendar components, rejects impossible dates instead of rolling them forward, and preserves the input calendar day. Its fixed UTC formatting frame does not convert the source timestamp to UTC.
- Internal links open in same tab.
- External links open in new tab.
- Social post final completion requires saved live-link proof.
- Bell notifications for other people's actions: `user_notifications` (own rows readable, service-role writes), written by `src/lib/in-app-notify.ts`.
- Slack workflow alerts end with a bracketed link button (`[Open blog]`, `[Open post]`, `[Open thread]`, `[Submit link]`). `blogs_bulk_updated` links to `/blogs` with `[Open blogs]`, appends the change summary to the action line, and lists up to 10 titles plus `…and N more`.
- Slack deep-link base URL resolution is deterministic: `NEXT_PUBLIC_APP_URL` → `APP_URL` → `https://sighthound-content-ops.vercel.app`.
- Slack delivery suppresses preview unfurls (`unfurl_links: false`, `unfurl_media: false`) while retaining clickable links.
- Blog/social comment creation emits Slack alerts with full multi-line comment text plus actor context (`By: <name>`).
- Slack comment payload rendering preserves line breaks, caps length defensively, and neutralizes ping tokens before delivery.

## 6.1) Record detail section ordering contract
- On blog detail surfaces with links and history blocks:
  - `Comments` appears before `Links`.
  - `Links` appears above assignment/change history.
  - Assignment/change history remains the final block.
- On social post detail/editor surfaces:
  - Section order is `Setup` → `Assignment` → `Associated Blog` → `Write Caption` → `Review & Publish` → `Comments` → `Current Snapshot` → `Checklist` → `Assignment & Changes`.
  - Live-link inputs are part of `Review & Publish` (not a standalone `Links` section).
  - History/changes sections are labeled `Assignment & Changes` (not `Activity`).
- This ordering applies to both full pages and detail drawers.
- Both detail pages expose a top `Next Action` strip with:
  - primary CTA and owner handoff summary
  - explicit saved/unsaved state
  - preflight readiness count and missing-field jump cues
- Both detail pages include a compact in-page section navigator (`Jump to`) with anchor links.
- Assignment/change history readability is improved via grouped day buckets and clearer empty-state guidance.
- Detail-page responsive rail contract:
  - At `lg`+, both `/blogs/[id]` and `/social-posts/[id]` render a right rail column for next-action/preflight context.
  - Below `lg`, right-rail cards collapse into the primary column in normal document flow.
  - Sticky positioning is applied to a single right-rail wrapper on `lg`+ to avoid multi-sticky collision.

## 7) API behavior contract (high-level)
- Workflow transitions are API-authoritative.
- Request validation occurs at API boundary.
- Client-side transitions cannot bypass server transition rules.
- API responses follow a stable success/error contract for predictable client behavior.
- Plan on ideas (migration `20261224120000_idea_planned_date_and_writer.sql`): `blog_ideas.planned_date` (`date`, nullable) and `blog_ideas.planned_writer_id` (nullable FK to `profiles`, `on delete set null`). Written directly by the Ideas page under existing RLS and the `blog_ideas_conversion_only` trigger, so only the creator or an admin can set them. Both are plain plan data: no notification, Slack event, task or overdue check reads them. Conversion (New Blog page and `create_blog`) pre-fills the blog's `scheduled_publish_date` and `writer_id` from them. On the New Blog page a `planned_date` on or after today takes precedence over the `Scheduled date:` text rule and over Convert with AI; a passed `planned_date` leaves the date empty with the same "has passed" note. "Past date" is `planned_date < today` in the user's time zone. The migration must be applied before this code is deployed, because the Ideas page selects both columns.
- Canonical ideas delete route is `DELETE /api/ideas/[id]`; legacy `DELETE /api/ideas/[id]/delete` is retired and returns `410 Gone`.
- `GET /api/internal/metrics` requires the locked `manage_users` permission.
- Middleware gate for protected pages validates Supabase session identity in addition to cookie presence.

### 7.1) Ask AI contract (`POST /api/ai/assistant`)
- Ask AI is workflow-advisory only and must not mutate record state.
- Request shape includes:
  - `entityType`, `entityId`, `userId`, `userRole`
  - optional `prompt` (natural-language question, max 500 chars)
  - optional `userTimezone` (IANA string, max 64 chars; default `America/New_York`)
  - optional `history` (max 4 earlier `{ prompt, answer }` turns; context for follow-ups only, never a source of facts; such requests skip the response cache)
- Deterministic context extraction + blocker detection remain authoritative.
- Prompt interpretation path:
  - Gemini interpretation is attempted first when configured/available (default model `gemini-2.5-flash`).
  - Gemini client performs one-shot retry on 429 / 5xx / network / timeout with ≈400ms backoff.
  - Local deterministic intent routing is the required fallback path when Gemini is unavailable, fails, or returns invalid JSON/schema.
  - `ASK_AI_REQUIRE_GEMINI=true` disables the fallback and returns `503`. The 503 message distinguishes “not configured” from “temporarily unavailable”.
- Grounded RAG metadata:
  - Every request also calls `fetchFacts(entityType, entityId)` to retrieve authoritative record metadata under the caller’s RLS.
  - Coverage: blogs (title, site, writer/publisher names, created/scheduled/display/actual publish dates, duration), social posts (title, type, product, canva link, platforms, caption, creator/reviewer/assigned-to names, scheduled date, live links, associated blog), ideas (title, site, creator, created date, converted status).
  - Idea entity state must query only live-confirmed `blog_ideas` columns; because `updated_at` is absent, its cache version is derived from the selected field snapshot.
  - The `ideas` PostgREST path is not exposed and its underlying SQL relation is unconfirmed; idea reads use `blog_ideas`.
  - Assignee UUIDs are resolved to display names via profile joins. If RLS clips a joined profile, facts expose an `*Unavailable` flag so prose discloses “name isn’t available to you” instead of inventing a name.
- Factual intents are grounded strictly in `FactContext` and must never hallucinate:
  - `identity` answers title (and site/type/product for social posts).
  - `people` answers writer / publisher / creator / reviewer / assignee.
  - `timeline` answers creation, schedule, and publish dates plus draft-to-publish duration for blogs.
- Blog timeline answers prefer `actualPublishedAt` over `displayPublishedDate`; when the two differ, the displayed date is disclosed as “shown as …”.
- Workspace requests (`entityType = "workspace"`, on Dashboard / Tasks / Calendar) read the whole team's open blogs and social posts under the caller's RLS, capped at 40 items sorted caller-first. Each item exposes a friendly stage, who it is waiting on (by name), overdue flag, days since last update, and whether it is the caller's. The deterministic fallback is a count summary plus the items waiting on the caller and the overdue ones. Answers link to the records they name (max 6). Facts sent to the model carry names, never email addresses.
- "Can move on" answers account for the next stage's missing required fields; "who acts now" comes from one shared helper (pill, answers and model snapshot agree); unpublished blogs never report their pre-filled display date as published; a post awaiting its live link is never late.
- Model answers may not contain URLs other than the curated links; record text is marked as data in the prompt.
- Ideas never report workflow blockers (including the terminal-stage blocker); ideas are intake-only.
- When `questionIntent` is factual, `blockers`, `qualityIssues`, `nextSteps` are empty and `confidence` is `0`.
- Response includes deterministic workflow data plus prompt-specific metadata:
  - `questionIntent` (includes `identity`, `people`, `timeline` in addition to workflow intents)
  - `answer`
  - `responseSource` (`deterministic` or `gemini`)
  - optional `aiModel` when Gemini is used
- Provider/UI contract:
  - The Ask AI provider uses an AbortController to dedupe in-flight requests; navigation/new requests cancel prior ones.
  - The panel shows the conversation as a thread and keeps the input available for follow-ups. Thread and state clear on route change, on close and on “Start over”; `clearResponse()` preserves `lastPrompt` so the Retry button can replay it.
  - Gemini-authored answers render as a plain message (up to 900 characters, `- ` list lines allowed); the `Current State` heading and an "AI model isn’t available" notice appear only on deterministic fallback answers. The confidence meter is no longer shown.
  - Rule-engine blocker cards accompany a Gemini answer only for `blockers` / `requirements` / `transition` / `next_steps` intents; quality cards only for `quality`.

## 8) Date and timezone contract
- User-facing timestamps are rendered by user timezone preference.
- Date-only values use date-only formatter utilities to avoid timezone day shifts.
- Comments, timelines, and assignment/history surfaces follow the same user-timezone rendering rule.
- Calendar timezone rendering must resolve from `profiles.timezone` first, with `America/New_York` as the only fallback.
- Exception: admin Activity History in Settings may render UTC for cross-user operational consistency.

## 9) Import behavior contract
- Import supports selective column inclusion.
- Import supports row selection before commit.
- Required key columns must be present.
- Optional missing values can use deterministic fallback rules.
- Existing rows can be updated when import identity match succeeds.

## 10) Associated Content Visibility Contract (MUST)
Blogs and social posts support bidirectional navigation and context visibility through associated content relationships:

### Data Model
- Blogs have many Social Posts (`blogs.id ↔ social_posts.associated_blog_id`)
- Social Posts belong to zero or one Blog (`social_posts.associated_blog_id ↔ blogs.id`)
- The association is optional for social posts and optional for blogs

### Dashboard
- Dashboard mixed-content rows display associated content metadata:
  - Blog rows show: count badge + truncated titles of linked social posts
  - Social rows show: associated blog title (if linked)
- Clicking "Associated Content" navigates:
  - Blog → `/social-posts?associated_blog={blogId}` (filters by this blog)
  - Social → `/blogs?filter={blogId}` (filters to single blog view)

### Detail & Editor Views
- Blog detail drawer: "Associated Social Posts" collapsible section after Links, showing:
  - Post title (clickable → `/social-posts/[id]`)
  - Status and type badges
  - Scheduled publish date
  - Platform assignments
- Social detail page: "Associated Blog" context card before Comments, showing:
  - Blog title (clickable → `/blogs/[id]`)
  - Writer/Publisher workflow status
  - Scheduled publish date
  - Quick links to draft doc and live blog

### Filtering & Search
- Social posts list has dedicated "Associated Blog" dropdown filter:
  - Default value: `all` (no filter)
  - Shows all blogs with linked social posts
  - Respects URL params: `?associated_blog={blogId}`
  - Updates pagination and active filter pills when changed
  - Clears with "Clear all filters" action
- Search includes associated blog metadata (title, slug) for text matching

### API Contracts
- `GET /api/blogs/[id]/associated-social-posts` — Fetch social posts linked to a blog
- `GET /api/social-posts/[id]/associated-blog` — Fetch blog linked to a social post
- Database queries include `associated_blog` joins for full context rendering

### Navigation Pattern
- Dashboard → Associated Content click → Filtered list view
- List view → Associated blog filter selection → Filtered results with pill indicator
- Detail views → Associated content card click → Full detail page or list view

## 11) Inbox surface contract
- Route: `src/app/inbox/page.tsx`. Read-only aggregator — no mutations.
- Tabs: `Required`, `Waiting`, `Activity`.
  - `Required` / `Waiting` consume `GET /api/dashboard/tasks-snapshot` (same classifier as My Tasks and the dashboard snapshot).
  - `Activity` consumes `GET /api/activity-feed?limit=25`.
- Each row deep-links to the underlying detail page:
  - blogs → `/blogs/[id]`
  - social posts → `/social-posts/[id]`
- Archive, snooze, and per-item unread state are out of scope until a `notification_states` (or equivalent) migration lands; the scaffold must not claim they exist.
- Timezone rendering uses `profiles.timezone` (fallback `America/New_York`) via `formatDateInTimezone()`.

## 11a) Idea prefill API contract
- Endpoint: `POST /api/ideas/[id]/prefill` with `{ target: "blog" | "social_post", today: "YYYY-MM-DD" }`. Saves nothing.
- Requires `view_ideas` plus `create_blog` or `create_social_post` for the target. Shares the Ask AI rate limit; telemetry intent is `idea_prefill`.
- Response: `{ prefill: { scheduledDate, dateNote, dateStated, product, type, platforms, notes, source, fallbackReason? } }`. `source` is `gemini` or `deterministic`; a model failure still returns 200 with the values the idea states. The whole model step is capped at 12 seconds.

## 12) Global search API contract
- Endpoint: `GET /api/search?q=<query>`.
- Authentication: requires signed-in session via `authenticateRequest()`.
- Visibility filtering is permission-driven (`hasPermission`):
  - `view_dashboard` → include blogs.
  - `view_social_posts` → include social posts.
  - `view_ideas` → include ideas.
- Query shape:
  - Empty query returns most-recently-updated blogs/social posts; ideas are ordered by `created_at` because `blog_ideas` has no `updated_at` column.
  - Non-empty query splits into words; every word must be in the `title` (one case-insensitive `ilike` per word, any order). User-typed `%`, `_` and `\` are stripped; a typed quote matches straight or curly quotes.
- Each table is read 25 rows deep (newest first), then ranked (starts-with, word-start, anywhere) and mixed so each kind keeps up to 4 slots; at most 15 results are returned. Response shape: `{ query, results: SearchResult[] }`. If every searched table fails the response is 500 `{ success: false }`, never an empty 200.
- `SearchResult` fields: `id`, `title`, `kind` (`blog` | `social` | `idea`), `site`, `href`, `statusLabel?`, `converted?` (ideas). A converted idea's `href` is its blog; an open idea's is `/ideas?focus=<id>` (the Ideas page scrolls to and highlights it).
- Response headers: `Cache-Control: no-store`.
- Performance budget: <250 ms p50 (tracked via `palette:first-result` mark).

## 13) UX primitives contract (library level)
Primitives authored under `src/lib`, `src/components`, and `src/hooks` are canonical. Consumers must use them instead of duplicating logic. Current set (see also `AGENTS.md` “UX Primitives Authority” and `docs/UX_UPGRADE_PLAN.md`):
- Libraries: `motion.ts`, `optimistic.ts`, `preflight.ts`, `clipboard.ts`, `next-action.ts`, `saved-views.ts`, `record-deep-link.ts`, `shortcut-hints.ts`, `perf-marks.ts`.
- Components: `skeleton.tsx`, `empty-state.tsx`, `onboarding-tour.tsx`, `next-action/`, `bulk/selection-cart.tsx`, `ai/based-on-panel.tsx`.
- Hooks: `useBulkSelection.ts`, `useDensityPreference.ts`; `useSidebarState.ts` extended with responsive auto-collapse below 1400px when no explicit preference is set.
- Design tokens: spacing, radius, elevation, and motion values defined in `src/app/globals.css` (`:root`) and mirrored in `src/lib/motion.ts`; durations collapse to `0ms` under `prefers-reduced-motion`. Documented in `docs/DESIGN_TOKENS.md`.
- Performance targets: `docs/PERFORMANCE_BUDGET.md`.

Adoption across existing dashboard, tasks, blogs, social-posts, and calendar surfaces is tracked in `docs/UX_UPGRADE_PLAN.md` — see the `Adoption Matrix` there for the authoritative “shipped vs adopted” state. These primitives must not be claimed as deployed on a given surface until that surface actually imports them.

## 13.1) Authored UI composition contract
- Workspace surfaces should establish hierarchy through composition: one dominant work region, quiet supporting context, and state-driven accents.
- Shared primitives (`Button`, `Card`, `Badge`, `EmptyState`, `Skeleton`, `Tooltip`, `AppIcon`) are the visual seam for touched surfaces; page-level variants should not duplicate their behavior.
- Decorative gradients and idle motion are not default treatments. Motion must communicate interaction or state and collapse under `prefers-reduced-motion`.
- Empty, loading, error, and focus states must remain explicit and actionable.
- Shortcut key combinations remain discoverable through the shared shortcuts modal rather than persistent main-page chrome.
- Calendar month/week/stream surfaces use opaque neutral tiles and shared marker dots for site/type identity; today/focused dates use borders or inset rings, and stream headers remain opaque so sticky positioning is stable.
- Non-interactive Ask AI next steps, informational quality items, comments, and assignment history use divided rows instead of repeated nested cards; critical and warning states retain semantic callouts.
- Login ambient treatment uses one low-opacity brand accent and a static wave; decorative blur and idle motion must not compete with the sign-in form.
- This contract is visual-only and does not change workflow status values, API shapes, permissions, or data storage.

## 14) Definition of done for workflow changes
A workflow change is complete only when:
1. Status/transition logic is updated and validated.
2. Required-field gates are enforced.
3. Queue ownership behavior remains consistent.
4. Documentation is updated in:
   - `README.md`
   - `HOW_TO_USE_APP.md`
   - `OPERATIONS.md`
   - `SPECIFICATION.md`
## 15) Home page rendering contract
`/` is a Server Component (`src/app/page.tsx`). Dashboard summary + tasks snapshot are fetched server-side before the initial HTML is returned.
- Session is read via `@supabase/ssr` cookie-based client inside `src/app/home-data.ts` (which delegates to the shared `getSupabaseServerClient()` in `src/lib/supabase/ssr.ts`). The session's `access_token` is forwarded as a `Bearer` header to the existing `/api/dashboard/summary` and `/api/dashboard/tasks-snapshot` endpoints — the API contracts themselves are unchanged.
- Data shaping runs server-side via `src/app/home-work-buckets.ts` (`buildWorkBuckets`) and passes a fully-resolved `WorkBucket[]` into JSX at render time.
- The only client island on `/` is `src/app/home-bucket-link.tsx` (`HomeBucketLink`). It wraps `<Link href="/tasks">` with an `onClick` that writes `setDashboardFilterIntent(...)` to client storage before navigation. All other bucket tile presentation is server-rendered.
- The route is declared `export const dynamic = "force-dynamic"` so per-user dashboard data is never collapsed into a cross-user static cache.
- Unauthenticated viewers render the same "Hi there," empty-state shell as before — no forced redirect from `/` itself. Redirects on unauthenticated access belong to the layout/auth-provider chain, not this route.
- Error envelope, empty-state copy, and role pill are all rendered server-side. The previous client-side loading spinner and randomized loading messages are removed because data resolves before first paint.
- When adding new interactivity to `/`, keep the surface minimal: every new `onClick`/`useEffect` incurs a client component boundary that pulls shared chunks back into the route's First Load JS.
## 16) Authentication architecture (MUST)
Authentication is enforced at three layers. Each layer is independent and none is load-bearing on its own — removing any one of them creates a hole.
### 16.1) Edge middleware (`src/middleware.ts`)
- Runs on every request except paths starting with the prefixes in `AUTH_BYPASS_PREFIXES` (`src/lib/middleware-auth.ts`): `/login`, `/api`, `/_next`, `/favicon`, `/public`.
- Gate 1: if there is no session cookie (`sb-<project>-auth-token`, or its `.0`/`.1` chunks; any other `sb-` cookie, including the OAuth `-code-verifier`, does not count), `302` to `/login`. This is a fast-path that avoids a Supabase round-trip for obviously-unauthenticated requests.
- Gate 1b: if the Supabase env vars are missing, `302` to `/login` (fail closed; never serve protected pages unchecked).
- Gate 2: if an `sb-` cookie exists but `supabase.auth.getUser()` returns an error or no user, `302` to `/login`. This handles expired/invalid sessions.
- On success, the `NextResponse` is constructed with the cookies Supabase wants to set (session refresh happens here, not in Server Components). The middleware MUST use the `getAll`/`setAll` cookie methods and write every cookie onto one response: sessions are split into chunks (`sb-…-auth-token.0`, `.1`), and the deprecated `get`/`set`/`remove` pattern rebuilt the response per cookie, dropping chunks (refresh storms and `/login` bounces; fixed 2026-12-07, test `tests/middleware-session-cookies.test.ts`).
- `/login` is explicitly bypassed — otherwise the redirect would loop.
### 16.2) Server Components (`/`, `/login`)
- Use `getSupabaseServerClient()` from `src/lib/supabase/ssr.ts`. This is a `createServerClient` wired to Next's `cookies()` with a no-op `setAll()` — Server Components cannot write cookies, so session refresh is the middleware's job, not this layer's.
- `/login`: on render, call `supabase.auth.getSession()`. If a session exists, `redirect("/settings" | "/")` before any HTML is sent. The `reconnect` search param switches destination to `/settings`.
- `/`: on render, read session, forward `access_token` as `Bearer` to the internal API routes. If session is null, render the unauthenticated "Hi there," shell (matches pre-migration behaviour; explicit redirect to `/login` from `/` is left to the middleware).
- Both routes are `export const dynamic = "force-dynamic"` to prevent per-user state from being collapsed into a static cache across users.
### 16.3) Client layer (`AuthProvider` + browser client)
- `src/lib/supabase/browser.ts` creates the browser Supabase client via `createBrowserClient` (from `@supabase/ssr`, which mirrors session state into cookies automatically).
- `src/providers/auth-provider.tsx` wraps the root layout. On mount it calls `supabase.auth.getSession()`, then subscribes to `onAuthStateChange`. Whenever the session changes it refetches `profile`, `user_integrations`, and `role_permissions`, then calls `logLoginEvent(userId)` (fire-and-forget) for the audit trail. Supabase reports the same session several times on page load, so the provider loads once per access token (`applySessionOnce`); duplicate events wait on that load instead of refetching and logging again.
- A failed profile/permission load is not cached by `applySessionOnce`, so the next session event retries it.
- `useAuth()` exposes `session`, `user`, `profile`, `permissions`, `googleConnected`, `slackConnected`, `hasPermission`, `refreshProfile`, `refreshPermissions`, `refreshIntegrations`, and `signOut`.
### 16.4) Sign-in paths (MUST)
1. **Email + password (interactive)** — `src/app/login/login-form.tsx#handlePasswordSignIn`:
   - `supabase.auth.signInWithPassword(...)` → browser client writes `sb-*` cookies.
   - On success: `router.replace(destination)` followed by `router.refresh()` so the destination's Server Components observe the new cookie.
   - The form keeps `isSubmitting = true` through the navigation so the button stays disabled.
2. **OAuth (Google, Slack)** — `handleGoogleSignIn` / `handleSlackSignIn`:
   - `supabase.auth.signInWithOAuth({ provider, options: { redirectTo: ${origin}${destination} } })` with provider strings `"google"` and `"slack_oidc"` (do not change these).
   - Browser navigates to the provider, provider returns to Supabase, Supabase returns to `${origin}${destination}`.
   - On return, middleware bounces the user to `/login` because cookies have not been written yet. `buildLoginRedirectUrl()` (`src/lib/middleware-auth.ts`) copies `code`, `error`, `error_code` and `error_description` onto the `/login` redirect; without that the sign-in cannot complete. DO NOT replace it with a bare `/login` redirect.
   - Only `@sighthound.com` accounts may sign in. The rule is the `enforce_sighthound_email_domain` trigger on `auth.users` (migration `20261125130001`); the Google `hd` hint and the admin create-user check are conveniences. A rejected account returns to `/login?error=...` and the form shows a sign-in error.
   - The browser Supabase client detects the hash / code on page load, exchanges it, and fires `onAuthStateChange`. AuthProvider updates its React state.
   - `login-form.tsx` has a session-watching `useEffect` whose sole purpose is to catch this case: when `session` becomes non-null, it `router.replace(destination)` + `router.refresh()`. DO NOT remove this effect — it is the only thing that completes the OAuth return chain.
   - A new account always starts as `viewer` (read-only), whatever the sign-up data says (migration `20261207160000`); an admin assigns the working role in Settings. Deactivated accounts are blocked in the database by migration `20261207130000`.
   - A new viewer's first sign-in notifies every active admin through the bell (`awaiting_action`, link `/settings`), sent from `logAccessEvent` in `src/lib/access-logging.ts` when that person has no earlier `login` row. It is not a trigger on `profiles`, because admin-created and imported accounts also insert profiles. The app shell shows a read-only note to any viewer.
   - A `login` row is written once per person per browser tab (`shouldLogLogin`, `src/lib/login-log.ts`), never during quick view. Token renewals and tab focus do not count.
3. **Already-signed-in user hits `/login`** directly — handled by the Server Component redirect at render time; no client code runs.
### 16.4a) Quick view (admin "view as team member")
- `POST /api/admin/quick-view` first writes an `access_logs` row (`event_type = 'quick_view'`, `details.action = 'start'`, target in `details`) and refuses to start if that write fails; migration `20261209120000` allows the event type. `DELETE /api/admin/quick-view` writes the `end` row when the admin returns (best effort). Both appear in Activity History as "Viewed As Team Member".
- Limit: while active, every write is saved as the target person. The record shows only that the admin viewed as them, not which writes were theirs.
- The saved admin tokens expire after 2 hours (`QUICK_VIEW_MAX_AGE_MS`). Sign-out during quick view uses `scope: "local"` so the target's other sessions stay valid.
- Admin-set passwords (Create User and Set New Password) must be 12–128 characters with an uppercase letter, a lowercase letter, a number and a symbol (`src/lib/password-policy.ts`). Google and Slack sign-in are not affected.
### 16.5) Sign-out
- `useAuth().signOut()` → `supabase.auth.signOut()` clears cookies. The next navigation goes through middleware and is redirected to `/login`.
### 16.6) API route auth contract
- Routes under `/api/*` bypass the middleware redirect but enforce their own auth via `authenticateRequest()` in `src/lib/server-permissions.ts`, which requires an `Authorization: Bearer <access_token>` header.
- Callers:
  - Client code reads `useAuth().session?.access_token` and includes it in `fetch()` headers.
  - Server Components (currently only `/`) read `session.access_token` from the SSR client and forward it the same way.
- `authenticateRequest()` rejects non-GET requests from view-only accounts except the self-service routes in `isViewOnlyRequestAllowed()` (`/api/users/profile`, `/api/users/notification-preferences`, `/api/users/integrations`), which scope writes to the caller.
- `POST /api/ai/assistant` verifies the bearer token with Supabase and takes `userId` / `userRole` from the caller's active profile; body values are ignored. `viewer` is an accepted role.
- Login and dashboard-visit access logs are written by server actions that take the session token and resolve the user from it.
### 16.7) Invariants (do not break)
- `/login` MUST remain in `AUTH_BYPASS_PREFIXES` or the redirect loops.
- Both auth-aware Server Components MUST declare `export const dynamic = "force-dynamic"`.
- The session-watching `useEffect` in `login-form.tsx` MUST stay — removing it breaks OAuth return.
- `getSupabaseServerClient()` is read-only on cookies; any code that tries to write cookies from a Server Component will throw at runtime. Session refresh is middleware-only.
- OAuth provider strings are `"google"` and `"slack_oidc"` — do not rename.
- `redirectTo` in `signInWithOAuth` MUST be an absolute URL (use `NEXT_PUBLIC_APP_URL` with `window.location.origin` fallback).
## 17) PDF Export Standard
The app uses one standardized branded export path for printable / PDF-ready table snapshots.
1. Shared implementation lives in `src/lib/pdf-export.ts`.
2. The helper set is:
   - `openBrandedPdfExport()` — client popup + print dialog launcher
   - `renderBrandedPdfHtml()` — pure HTML renderer used by tests and server routes
   - `buildExportFilename()` — canonical filename generator
3. Every export includes:
   - Sighthound logo (absolute URL resolved from origin)
   - Blurple→Red-Orange top gradient stripe
   - Title + generated-at metadata
   - Context block (actor, timezone, scope, sort, active filters)
   - Paginated `<table>` with repeating header row (`page-break-inside: avoid`)
   - Footer with `counter(page) / counter(pages)` page number
4. Supported tone chips use the `PdfStatusTone` union and mirror the in-app status palette (`src/lib/table-row-tones.ts`).
5. Filename contract: `content-relay_{surface}_{scope}_{YYYYMMDD-HHmm}_{tzAbbr}.{ext}` (e.g. `content-relay_blogs_selected_20260421-0852_ET.pdf`).
6. Server endpoint `POST /api/exports/pdf` returns print-ready HTML for future Puppeteer / Playwright conversion workflows. Cell values are sanitized to string / chip shapes only; row cap 5,000.
7. Covered surfaces: Dashboard, Blogs, My Tasks, Social Posts list.
8. Contract test: `tests/pdf-export.test.ts` locks brand tokens, logo resolution, gradient stripe, Lexend loading, page counter, chip palette, landscape switch, HTML escaping, and filename pattern.

## 18) Read-only remote MCP API contract
### Transport and authentication
- Route: `POST /api/mcp`, Node.js runtime, official `@modelcontextprotocol/server` SDK, stateless Streamable HTTP with JSON responses. Request bodies are capped at 64 KiB.
- Supports either `Authorization: Bearer <MCP_API_TOKEN>` at `/api/mcp` or `MCP_URL_SECRET` in the single path segment at `/api/mcp/s/[secret]`. Both use fixed-length SHA-256 digests and `timingSafeEqual`; missing and invalid credentials return the same opaque `401`.
- The URL-secret route delegates to the same request handler as the bearer route, including configured active-actor resolution, permission checks, per-instance rate limiting, tool registration (including Phase 2 write tools when enabled), and best-effort telemetry.
- Vercel Runtime Logs and Log Drains may record the actual credential-bearing request path. This platform-log exposure is explicitly accepted by the owner and is not redaction. Application-controlled logs use `/api/mcp/s/[redacted]`; code must not log or echo the secret in responses, errors, or telemetry. See `OPERATIONS.md` §14 for the operational risk and Preview sentinel check.
- `MCP_ACT_AS_USER_ID` is the only actor source. It must be a UUID for an active profile. The route resolves the active profile and role permissions using the shared server-permission path; an invalid, missing, or inactive actor fails closed with `503`.
- No tool input accepts an actor identity. All callers share one configured actor and its permission set. This is not per-user authorization.
- The route uses the service-role database client for read queries. Each tool must enforce its explicit application permission before any protected query; RLS is not the enforcement boundary for this endpoint.

### Phase 1 tools
- `list_blogs`: filters by site, overall status, writer UUID, publisher UUID, scheduled date range, archive state, and title/slug search; bounded pagination (`limit` 1–100, `offset` 0–10,000). Archive listing additionally requires `view_archived_blogs`.
- `get_blog`: requires exactly one UUID or slug; includes metadata, up to 50 recent comments, and the latest 20 assignment-history rows. Archived records are hidden from actors without `view_archived_blogs`.
- `list_users`: active Relay users (id, name, email, roles) with optional name/email search, so names resolve to the ids assignment tools need.
- `list_social_posts`: title search plus filters by product, type, status, one or more platforms, and associated-blog UUID (including explicit null); bounded pagination; includes linked-blog context and `social_post_links`.
- `get_social_post`: fetches by UUID and includes linked-blog context and `social_post_links`.
- `list_ideas`: reads only confirmed `blog_ideas` columns and filters by site, converted state, title, planned date range (`planned_from`/`planned_to`, inclusive) or `planned_writer_id`; returns `planned_date` and `planned_writer_id`; bounded pagination.
- `get_my_tasks`: accepts no arguments and uses the configured actor plus the shared task classification/ownership logic. It deduplicates multiple blog associations, with `action_required` taking precedence over waiting states.
- Permissions: blogs `view_dashboard`; social posts `view_social_posts`; ideas `view_ideas`; tasks `view_my_tasks`. Archived-blog listing additionally requires `view_archived_blogs`.
- All schemas reject unknown fields. List limits are capped at 100 and offsets at 10,000. Search metacharacters that normalize to an empty string return no matches rather than dropping the search filter.
- Every tool description states that Relay stores metadata rather than article text, drafts use `google_doc_url`, and article-text revision history is unavailable.
- MCP search values keep punctuation as single-character wildcards (`sanitizeOrSearchValue`), so emails and punctuated titles match without breaking the PostgREST `or()` filter. `set_social_post_assignments` applies the create-time reviewer rule (`review_social_post`) and refuses a view-only worker.
- Connector exemption: writes made through the MCP write tools may complete writing without a Google Doc link; every other rule, including the live URL for publishing, applies.
- Read tools are annotated read-only. `MCP_MUTATIONS_ENABLED=true` additionally registers the Phase 2 write tools (`src/lib/mcp/tools/writes.ts`): create_blog, update_blog, add_blog_comment, create_social_post, update_social_post_brief, set_social_post_assignments, transition_social_post, set_social_post_live_links, reopen_social_post_brief, add_social_post_comment, create_idea, update_idea. Route-backed tools call the existing API route handlers as the configured actor (via `runAsMcpActor`), so route permission checks, workflow rules, Slack events and history apply unchanged; direct writes (social brief/assignments/live links, ideas) re-apply the table RLS ownership rule explicitly because the service-role client bypasses RLS. Writes are attributed to the actor through `createAdminClient({ actorUserId })`. `delete_idea` and `delete_social_post` call the existing DELETE routes (creator-or-admin; published posts cannot be deleted); `create_blog` accepts `idea_id` and marks the idea converted as the New Blog page does; the idea's `planned_date` and `planned_writer_id` become `scheduled_publish_date` and `writer_id` unless the caller passes its own (the writer is carried only when it is the actor or the actor has `change_writer_assignment`). `create_idea` and `update_idea` accept `planned_date` (`YYYY-MM-DD` or null) and `planned_writer_id` (an active user, or null). The server sends workflow `instructions` (stage order, lookup-before-write, confirm deletes) to every client. Every write attempt is audit-logged to `access_logs.details` (jsonb: `outcome`, `arguments`, `error`, `record`; migration `20261125120000_add_mcp_access_log_details.sql`, with a plain tool-name fallback until it is applied) and readable by admins through `list_mcp_changes`. Read tools still log the tool name only. No blog delete, wipe, import, admin or permission tools are exposed.

### Failure handling, limits, and telemetry
- Tool-level permission failures are reported as permission errors before queries. Invalid inputs return a safe validation error; query failures return a generic tool failure without raw database details.
- A best-effort sliding-window limiter permits 60 authenticated HTTP POST requests per minute per Node process. It is in-memory and not global across Vercel instances or cold starts.
- Each tool invocation attempts to write only `user_id`, `event_type = 'mcp_tool_call'`, and `tool_name` to `access_logs`; credentials and tool arguments are excluded. Logging is fail-open.
- `supabase/migrations/20261105111500_add_mcp_tool_access_logs.sql` adds the nullable tool-name field and constraints for MCP calls. It is a file-only migration until separately applied. Before it is applied, log writes fail and are swallowed; returned tool data remains unaffected.
- `mcp_tool_call` rows are not currently represented in the unified Activity History API/UI.

### Client compatibility
- The bearer endpoint is `https://<app-domain>/api/mcp`; compatible clients must support Streamable HTTP and allow a static bearer Authorization header.
- Clients that cannot set a static header may use `https://<app-domain>/api/mcp/s/<MCP_URL_SECRET>`. Vercel may record this credential-bearing path in Runtime Logs and Log Drains; this is an accepted platform risk, not redaction. Application-controlled logs must use the fixed redacted path.
- Claude’s current custom-connector UI accepts a remote MCP URL and optional OAuth client credentials, but not a static bearer header. It can use the URL-secret endpoint, subject to the documented platform-log exposure.
- Operator configuration, Vercel setup, credential rotation, permissions, operational logging, and connector compatibility are maintained in `OPERATIONS.md` §14.
