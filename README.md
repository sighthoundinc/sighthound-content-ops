# sighthound-content-ops
Content Relay is a stage-based content operations app for managing blogs and social posts from intake to publication.

## What this app does
- Runs two delivery tracks: **Blogs** and **Social Posts**
- Enforces workflow stages and required-field gates
- Keeps ownership explicit so each record has a clear next actor
- Provides queue-first execution through `My Tasks`, `Dashboard`, and `Calendar`

## Pipeline overview
### Blog track
Not Started → Writing in Progress → Awaiting Writing Review → (Needs Revision ↔ Awaiting Writing Review) → Writing Approved → Publishing in Progress → Awaiting Publishing Review → Approved for Publishing → Published
- If Actual Published Date is blank, it is automatically captured when publishing is marked completed.
- Role nouns (`Writer`, `Publisher`, `Reviewer`) appear only when labeling a specific user acting in that role; stages/statuses use pipeline nouns (`Writing`, `Publishing`).

### Social track
Draft → In Review → Changes Requested → Creative Approved → Ready to Publish → Awaiting Live Link → Published

Social post create contract:
- Required at create: Product, Type, Assigned to, Reviewer
- Optional at create: Title, Platforms, Scheduled date, Associated blog
- Empty create title is normalized to `Untitled social post`

### Final gate
Social posts must include at least one valid public live link before they can move to `Published`.
- Save the matching LinkedIn, Facebook, or Instagram HTTPS post link before advancing; homepages are not publication proof.
- Brief details are locked during Ready to Publish and Awaiting Live Link. Reopen the brief before editing.
- Each handoff requires a next owner. If a concurrent change is reported, refresh the record before retrying.

## Daily usage pattern
1. Open `My Tasks`
2. Execute items in `Required by me`
3. Complete required fields/checklists
4. Move status forward only when gates are satisfied
5. Monitor `Waiting on Others` for handoff blockers
- Home standup cards and `My Tasks Snapshot` use the same assignment/action-state model, so actionable review assignments (including admin review assignments) stay aligned across both surfaces.
- When a user has multiple associations on the same blog, the selected card/snapshot classification prioritizes actionable work (`Required by me`) over waiting states.
- Social ownership classification on home/snapshot reads current assignee ownership first and falls back safely to legacy owner columns when needed.
- Dashboard overview social metrics also use ownership fallback behavior so social counts stay visible during temporary schema-cache drift.
- Dashboard summary/snapshot/overview APIs use short-lived per-user caching (30s) to reduce repeated query load during frequent page switching.
- Dashboard and Social Posts list search use a short debounce (`180ms`) so filtering remains responsive while typing.

## Core pages
- `Dashboard`: cross-content queue and filter view, with overview cards loaded from server aggregation (`/api/dashboard/overview-metrics`)
  - overview/summary/snapshot endpoints return private short-lived cached responses (`Cache-Control` with 30s max-age + stale-while-revalidate) for smoother navigation
  - Lens options use a fixed triage order: `All Work` → `Needs My Action` → `Awaiting Review` → `Ready to Publish` → `Awaiting Live Link` → `Published Last 7 Days` (default lens: `All Work`)
  - Filter options show contextual counts so users can estimate impact before toggling a facet.
  - `Lens shortcuts` let users save and reapply frequently used lens selections with one click.
- `My Tasks`: assignment-first execution queue served by unified API (`/api/tasks/queue`)
  - advanced filters under `More filters` with scope-aware blog/social controls
- `Inbox` (`/inbox`): read-only aggregate of `Required`, `Waiting`, and recent `Activity` across blogs and social posts. Reads from the same snapshot + activity-feed endpoints the dashboard uses, so counts stay aligned. Archive/snooze are not yet available.
- `Blogs`: blog workflow list and details
- `Social Posts`: list/board/calendar and full social editor
  - list bulk delete runs selected requests concurrently and returns one aggregated deleted/skipped/failed summary
- `Ideas`: intake and conversion to blogs/social posts through `Smart Convert`, which fills the new form with what the idea states (AI reads loosely worded dates; without AI it uses the idea's own text) and saves nothing until the user creates
- `Calendar`: schedule planning and conflict visibility
  - three view modes via the mode toggle: `Month` (tile grid), `Week` (expanded tiles), and `Stream` (spreadsheet-style infinite weeks with one row per site per week; keyboard shortcut `S`)
  - top controls follow one hierarchy: sticky grouped `Prev/Today/Next` + month picker popover + `Month/Week/Stream`, then a compact secondary strip
  - a compact `Today · <date>` chip appears next to month selection for orientation
  - secondary strip uses neutral labels (`View`, content toggles, `Assigned to`) and avoids role-heavy wording
  - top controls use one outer container with lighter internal separation (lower border density)
  - active filter-pill row only renders when filters are active (no empty placeholder row)
  - `This Week` summary metrics card is removed and day header count badges are hidden to reduce visual clutter
  - month mode includes a subtle current-week background band for orientation
  - event cards use one metadata line by default (extra context in tooltip)
  - unscheduled empty states use quiet one-line muted messages
  - overview table includes previous/current/next-month scheduled items with normalized status pills across blog/social rows
  - unscheduled cards with zero count are passive (no expand chevron)
- `Settings`: profile, timezone, notifications, connected services

## Ask AI workflow helper
- Ask AI is guidance-only: it explains current workflow state, answers factual questions, and never changes data.
- `POST /api/ai/assistant` accepts an optional `prompt` (natural-language question), optional `userTimezone`, and optional `history` (earlier turns, so follow-up questions work).
- On Dashboard, Tasks and Calendar it answers from the whole team's open blogs and social posts (read under the caller’s RLS).
- Gemini-primary interpretation (default model `gemini-2.5-flash`, override via `GEMINI_MODEL`) with deterministic fallback; `ASK_AI_REQUIRE_GEMINI=true` locks it to Gemini-only in dev/staging.
- Workflow questions (“Why can’t I publish?”) return humanized blockers and next steps.
- Factual questions (“What is the title?”, “Who wrote this?”, “When was this published?”) read strictly from grounded RAG metadata loaded from the DB under the caller’s RLS — covers blogs, social posts, and ideas. Missing facts are disclosed, never invented.
- Ideas are intake-only: Ask AI never shows workflow blockers on an idea.
- Dates render in the user’s timezone (`profiles.timezone`) with `America/New_York` fallback.
- Response metadata includes:
  - `questionIntent` (workflow intents plus factual intents `identity`, `people`, `timeline`),
  - `answer`,
  - `responseSource` (`gemini` when Gemini is available, otherwise `deterministic` fallback),
  - optional `aiModel` when Gemini is used.
- In-panel UX: context-aware quick prompts, a conversation thread with a follow-up input, **Start over** button, Retry on error (replays last prompt), panel clears on navigation, and a notice when the AI model is unavailable and the rule-based view is shown instead.

Detail page ordering rule:
- Blogs: `Comments` → `Links` → `Assignment & Changes`.
- Social Posts: `Setup` → `Assignment` → `Associated Blog` → `Write Caption` → `Review & Publish` → `Comments` → `Current Snapshot` → `Checklist` → `Assignment & Changes`.
- On social post surfaces, use `Assignment & Changes` instead of `Activity`.
- Social workflow labels, next-action copy, and transition mappings in `src/lib/status.ts` are centralized from `src/lib/social-post-workflow.ts` and guarded by `src/lib/social-post-workflow.contract.test.ts`.
- Both detail pages include:
  - top `Next Action` strip (primary CTA + owner handoff context + preflight)
  - `Jump to` section navigator
  - explicit save-state indicator (`Unsaved changes` / `All changes saved`)
- Responsive detail layout:
  - `lg`+ screens show a sticky right rail for high-priority workflow controls.
  - Smaller screens stack those controls into the main content flow for consistent readability.

## Workflow ownership model
- Work stages are owned by the execution owner
- Review stages are owned by reviewer
- Terminal stages are complete and have no active owner

## Timezone display contract
- User-facing date/time/timestamp values render in the logged-in user’s selected timezone (`profiles.timezone`).
- Fallback timezone is `America/New_York` when a user timezone is not set.
- Comments, timelines, and record history follow the same user-timezone rule.
- Exception: admin Activity History in Settings may display UTC for cross-user operational consistency.

## Slack workflow alerts
- Workflow Slack notifications are posted to `#content-ops-alerts`.
- `Open link:` deep links are generated server-side from canonical content IDs and use resilient app URL fallback (`NEXT_PUBLIC_APP_URL` → `APP_URL` → `https://sighthound-content-ops.vercel.app`).
- Slack delivery keeps links clickable while suppressing previews (`unfurl_links: false`, `unfurl_media: false`) for both bot-token and webhook paths.
- Blog and social comment creation also posts to Slack with `Action: New comment`, `By: <name>`, and full multi-line comment text.
- Comment notifications preserve line breaks and neutralize Slack ping tokens to avoid accidental channel/user pings.

## Authored UI direction
- The workspace favors deliberate hierarchy over a uniform card grid: one dominant work region, quiet supporting context, and semantic state accents.
- Shared visual primitives provide the consistent seam for buttons, icons, tooltips, empty/loading/error states, surfaces, and motion.
- Decorative gradients and idle animation are intentionally limited; state and interaction should explain movement.
- Calendar surfaces are flat and opaque, with filled/outlined markers for site and content type and restrained border/ring emphasis for today and focus.
- Ask AI and record history use divided, readable rows; only semantic warnings and blockers receive stronger callout treatment.
- Login uses a single quiet brand accent and static wave so the form remains the primary anchor.
- Shortcut key combinations live in the shared shortcuts modal, not persistent page chrome.
- These refinements are presentation-only; workflow data, statuses, permissions, and APIs remain unchanged.

## Documentation map
- User workflow guide: `HOW_TO_USE_APP.md`
- Technical behavior/spec: `SPECIFICATION.md`
- Maintainer runbook: `OPERATIONS.md`
- Workflow summary brief: `docs/CONTENT_RELAY_DOCUMENTATION_BRIEF.md`
- UX upgrade rollout + primitive adoption: `docs/UX_UPGRADE_PLAN.md`
- Design tokens reference: `docs/DESIGN_TOKENS.md`
- Performance budgets: `docs/PERFORMANCE_BUDGET.md`
- Bundle-size autoresearch tool: `autoresearch/README.md` (runbook in `OPERATIONS.md` §12)

## Repository structure
- `src/` — Next.js app (App Router), components, libs, API routes
- `public/` — static assets
- `supabase/` — migrations and edge functions
- `tests/` — Jest + Playwright suites
- `scripts/` — maintenance and CI scripts
- `docs/` — living documentation; `docs/archive/` holds historical reports (see `docs/archive/README.md`); `docs/audits/app-audit-2025/` holds the audit kit
- `design-system/` — canonical brand tokens, assets, reference UI kits
- `deft/` — rules framework (see `AGENTS.md`)
- `data/` — versioned source data for scripts (e.g. legacy import spreadsheet)
- `autoresearch/`, `program.md`, `history/` — bundle-size autoresearch state
- `snapshots/` — read-only upstream llms.txt mirrors (`scripts/pull-upstream-llms.sh`)
- `eval/` — fixture/rule harnesses (e.g. Slack contract lint)
- `infra/` — deployment infra (Cloudflare Workers)
- Root docs — `README.md`, `SPECIFICATION.md`, `AGENTS.md`, `HOW_TO_USE_APP.md` (read at runtime by Ask AI), `OPERATIONS.md`, `CLAUDE.md`, `LICENSE`
- Generated output (`reports/`, `results/`, `coverage/`, `.next/`) is gitignored

## Home page rendering
- `/` is a Server Component. Dashboard summary + tasks snapshot are fetched server-side via `@supabase/ssr` cookies before the initial HTML is returned.
- Only the bucket tile `onClick` (filter intent) lives in a client component (`src/app/home-bucket-link.tsx`); everything else on `/` is server-rendered.
- Contract + constraints: `SPECIFICATION.md` §15.
## Authentication
- Three-layer model: edge middleware (`src/middleware.ts`), Server Components (`/`, `/login`) using `src/lib/supabase/ssr.ts`, and client state (`src/providers/auth-provider.tsx`) using `src/lib/supabase/browser.ts`.
- `/login` is a Server Component. Already-signed-in users are redirected server-side (`/` or `/settings` based on `?reconnect`); the `LoginForm` client island navigates after interactive password sign-in and carries a session-watching `useEffect` as the safety net for the OAuth return chain.
- Full contract: `SPECIFICATION.md` §16. Troubleshooting runbook: `OPERATIONS.md` §13.

## Local setup
Prerequisite:
- Node.js `26.x`
1. Install dependencies
```bash
npm install
```
2. Create local environment file
```bash
cp .env.example .env.local
```
Optional:
- Set `GEMINI_API_KEY` in `.env.local` to enable Gemini prompt interpretation for Ask AI.
3. Start the app
```bash
npm run dev
```

## Validation
Focused workflow checks use `npm run test:workflow`. Authenticated, read-only
editor probes use `npm run test:workflow:ui` with disposable test fixtures and
session configuration described in `OPERATIONS.md`. Offline handler tests do
not verify database policies or persisted ownership.
```bash
npm run lint
npm run typecheck
npm run check
npm run check:full
```

## Migration note
- Deploy social migrations `20260908134500`, `20260908135000`, and `20260908140000` before the atomic-transition API. They have been verified only on a disposable local database; remote rollout is a separate operation. See `OPERATIONS.md` for deployment and rollback constraints.
- Task/dashboard performance relies on composite indexes introduced for ownership/status-heavy query paths (social posts, blogs, and task assignments). Apply latest Supabase migrations before validating queue/summary performance.
- Legacy compatibility endpoint `DELETE /api/ideas/[id]/delete` is retired (`410 Gone`). Use `DELETE /api/ideas/[id]`.

## Read-only MCP
- Phase 1 exposes six read-only tools at `https://<app-domain>/api/mcp`: `list_blogs`, `get_blog`, `list_social_posts`, `get_social_post`, `list_ideas`, and `get_my_tasks`. An optional URL-secret endpoint is available at `/api/mcp/s/<MCP_URL_SECRET>`.
- Bearer and URL-secret requests use one active profile configured by the operator; callers cannot select another identity. Every tool applies that profile’s existing Content Relay permissions.
- Relay stores blog metadata, not article text. Drafts remain in Google Docs (`google_doc_url`), and article-text revision history is unavailable.
- Vercel runtime request-path logs may contain the URL secret; application-owned logs redact it as `/api/mcp/s/[redacted]`. Operator setup, credential handling, rate-limit scope, logging, and client compatibility are documented in `OPERATIONS.md` §14. The technical contract is in `SPECIFICATION.md` §18.
