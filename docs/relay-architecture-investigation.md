> **Historical snapshot, 2026-11-24.** Written before the MCP write tools, the audit log, the viewer role and the December security fixes shipped. Sections 5 to 7 (secrets, MCP integration points, gaps) are partly out of date; the code and `OPERATIONS.md` are authoritative. Kept for the architecture map in sections 1 to 4.

# Sighthound Content Relay — Engineering Handoff

**Scope:** Read-only source and tracked-migration review of `sighthound-content-ops`. No code or data was changed. The deployed URL, `sighthound-content-ops.vercel.app`, was supplied by the requester; this checkout alone cannot verify what is currently deployed.

## 1. Stack and hosting

- **Framework:** Next.js `15.3.8` with the App Router; React `18.3.1`.
- **Language:** TypeScript 5.
- **Package manager:** npm; `package-lock.json` is present.
- **Node:** `20.x`, specified in `package.json`.
- **Database/client:** Supabase Postgres using `@supabase/ssr` and `@supabase/supabase-js`.
- **Other notable dependencies:** Zod for request validation, Jest and Playwright for tests, `xlsx` for legacy spreadsheet import, and `lucide-react` for icons.
- **Vercel config:** `vercel.json` sets the Next.js framework, `npm run build`, and `npm install`. It does not declare a runtime, Vercel cron jobs, or other scheduled functions.
- **Runtime:** No Edge runtime declarations were found for the Next.js route handlers; they use Next’s default runtime. There is a separate Supabase Edge Function, which runs on Deno.
- **Deployment caveat:** Vercel dashboard settings and project linkage are not present in the repository, so the deployed project configuration, actual runtime mapping, and any dashboard-created cron jobs remain unverified.

Relevant files: `package.json`, `package-lock.json`, `vercel.json`, `next.config.ts`, `src/middleware.ts`, `supabase/functions/slack-notify/index.ts`.

## 2. Data model

### Source of truth

Blog, social-post, idea, profile, and workflow-history records live in **Supabase Postgres**. The app does not store blog article bodies in its own database. UI pages commonly read from Supabase using the authenticated browser client and rely on RLS.

The primary blog model is `BlogRecord` in `src/lib/types.ts`; query projections and compatibility normalization are in `src/lib/blog-schema.ts`. The schema begins in `supabase/migrations/20260311191500_init.sql` and is extended by later timestamped migrations.

### Blog fields

| Field | Database/model type | Meaning |
|---|---|---|
| `id` | UUID | Primary key. |
| `title` | Text, required | Blog title. |
| `slug` | Text, nullable, unique | URL slug. |
| `site` | `blog_site` enum | `sighthound.com` or `redactor.com`. |
| `writer_id` | UUID, nullable FK to `profiles` | Assigned writer. |
| `publisher_id` | UUID, nullable FK to `profiles` | Assigned publisher. |
| `writer_status` | `writer_stage_status` enum | `not_started`, `in_progress`, `pending_review`, `needs_revision`, `completed`. |
| `publisher_status` | `publisher_stage_status` enum | `not_started`, `in_progress`, `pending_review`, `publisher_approved`, `completed`. |
| `overall_status` | `overall_blog_status` enum | Derived aggregate status; app type lists `planned`, `writing`, `needs_revision`, `ready_to_publish`, `published`. |
| `google_doc_url` | Text, nullable | Link to the writing document; the article body itself is not stored here. |
| `live_url` | Text, nullable | URL of the externally published blog. |
| `target_publish_date` | Date, nullable | Legacy/compatibility date field; database triggers synchronize it with the scheduled date. |
| `scheduled_publish_date` | Date, nullable in TypeScript | Planned publish date. |
| `display_published_date` | Date, nullable in TypeScript | Date displayed by the app. A migration adds a database check preventing it from being null, so the TypeScript nullability is looser than the tracked DB constraint. |
| `actual_published_at` | Timestamptz, nullable | Actual publish timestamp, automatically captured when publishing completes if unset. |
| `published_at` | Timestamptz, nullable | Compatibility/legacy timestamp kept in sync with `actual_published_at`. |
| `status_updated_at` | Timestamptz | Time workflow status/assignment last changed. |
| `writer_submitted_at` | Timestamptz, nullable | Writer submission time. |
| `writer_reviewed_by` | UUID, nullable FK to `profiles` | User who reviewed the writer stage. |
| `writer_reviewed_at` | Timestamptz, nullable | Writer-stage review time. |
| `publisher_submitted_at` | Timestamptz, nullable | Publisher submission time. |
| `publisher_reviewed_by` | UUID, nullable FK to `profiles` | User who reviewed the publisher stage. |
| `publisher_reviewed_at` | Timestamptz, nullable | Publisher-stage review time. |
| `is_archived` | Boolean | Archive flag; distinct from deletion. |
| `created_by` | UUID, required FK to `profiles` | Record creator. |
| `created_at` | Timestamptz | Creation timestamp. |
| `updated_at` | Timestamptz | Last update timestamp; used for optimistic concurrency. |
| `legacy_import_hash` | Text, nullable; migration-only in `BlogRecord` | Import matching/deduplication hash derived from normalized site, title, and date. |

`overall_status` is maintained by database workflow logic rather than being an independent source of truth. The database status model changed through multiple migrations; use the current app types/status helpers and latest migrations rather than assuming every intermediate enum state is active.

**No blog body, keyword/tag, SEO metadata, article image, cover-image URL, or content-revision/version field was found** in the blog model or tracked migrations. `upload_cover_image` exists as a permission key, but no corresponding blog image field was found.

### Related content and history

- **Blog comments:** `blog_comments` stores `id`, `blog_id`, `created_by`, `comment`, `created_at`, and `updated_at`.
- **Blog activity/history:** `blog_assignment_history` stores `id`, `blog_id`, `changed_by`, `event_type`, `field_name`, `old_value`, `new_value`, `metadata` (JSONB), and `changed_at`. This is workflow/activity history, not article revision history.
- **Notification queue:** `notification_events` stores blog-linked event payloads and delivery status/errors; it is notification state, not content history.
- **Ideas:** `blog_ideas` stores a proposed title, site, description, creator, creation time, conversion flag, and optional `converted_blog_id`. `blog_idea_comments` stores idea comments/references. Conversion links an idea to a blog; the migration adds consistency logic to keep the conversion fields aligned.
- **Social posts:** `social_posts` is a separate workflow table. Its fields include title, product, type, Canva URL/page, caption, platform array, scheduled date, status, creator, worker and reviewer IDs, associated blog ID, creation/update timestamps, and current-assignment/reminder fields. Older `editor_user_id` and `admin_owner_id` fields are deprecated but retained for compatibility. `assigned_to_user_id` is maintained from the current status/worker/reviewer ownership.
- **Social links/comments/history:** `social_post_links` records one public link per platform; `social_post_comments` stores comments; `social_post_activity_history` records status, brief, assignment, and other changes.
- Social posts relate to blogs through nullable `associated_blog_id` → `blogs.id`; multiple posts may refer to one blog. Deleting the blog sets the association to null. Social post types are `image`, `carousel`, `link`, and `video`; products are `alpr_plus`, `redactor`, `hardware`, and `general_company`; platforms are LinkedIn, Facebook, and Instagram.
- **No uploaded social asset or design revision/version model** was found. Canva is represented by URL/page fields; publication proof is represented by platform links.

## 3. Routes and workflow logic

There are **19 page routes** and **40 API route files** under `src/app`.

### Page routes

| Route | Purpose |
|---|---|
| `/` | Personalized home with work buckets and task snapshot. |
| `/blogs` | Blog library/table, filtering, import, export, and detail access. |
| `/blogs/new` | Create a blog, optionally prefilled from an idea. |
| `/blogs/[id]` | Blog details and workflow editing. |
| `/blogs/cardboard` | Blog pipeline/board view. |
| `/calendar` | Calendar for blogs and social posts; includes month/week/stream views and exports. |
| `/dashboard` | Mixed-content dashboard and filtering. |
| `/design-system-preview` | Design-token/component preview route. |
| `/ideas` | Idea creation, comments/references, editing, and conversion to blogs. |
| `/inbox` | Read-only inbox scaffold for tasks and recent activity. |
| `/login` | Google, Slack, and email/password sign-in UI. |
| `/resources` | User Manual; the page title is “User Manual.” |
| `/settings` | Profile/workspace preferences, team/admin tools, integrations, notification preferences. |
| `/settings/permissions` | Role-permission configuration and permission audit entries. |
| `/settings/access-logs` | Access/activity log view. |
| `/social-posts` | Social post list and workflow surface. |
| `/social-posts/[id]` | Social post detail/editor. |
| `/tasks` | My Tasks queue. |
| `/updates` | App updates/changelog surface. |

### API routes

All API routes bypass the middleware page gate and must enforce authentication/authorization in their handlers. `GET` on `/api/blogs` and `/api/social-posts` is **not** implemented; those collection routes only create records.

| API route | Methods | Purpose |
|---|---|---|
| `/api/activity-feed` | GET | Recent merged blog and social-post activity for the notification/activity UI. |
| `/api/admin/access-logs` | GET | Login/dashboard access logs; non-admins are restricted to their own dashboard visits. |
| `/api/admin/activity-history` | GET, DELETE | Admin activity-history search/filter and cleanup; deletion can remove history and optionally comments. |
| `/api/admin/ai-health` | GET | Ask AI aggregate health/feedback metrics; relies on RLS for admin restriction. |
| `/api/admin/cleanup-orphaned-auth` | POST | Admin cleanup of orphaned auth users. |
| `/api/admin/permissions` | GET, PATCH, POST | Read permission matrix/audit, toggle permission, or reset a role to defaults. |
| `/api/admin/quick-view` | POST | Admin quick-view/role-context operation. |
| `/api/admin/reassign-assignments` | POST | Reassign workflow assignments. |
| `/api/admin/users` | POST, DELETE | Admin user creation and deletion operations. |
| `/api/admin/users/inactive` | DELETE | Purge inactive users. |
| `/api/admin/users/[userId]/password` | PATCH | Admin password update. |
| `/api/admin/wipe-app-clean` | DELETE | Destructive app-data wipe operation. |
| `/api/ai/assistant` | GET, POST | GET returns endpoint metadata; POST provides read-only workflow guidance for blogs, social posts, ideas, or workspace context. |
| `/api/ai/feedback` | POST | Saves Ask AI thumbs-up/down and optional comment under caller RLS. |
| `/api/blogs` | POST | Creates a blog; may emit a Slack event. |
| `/api/blogs/[id]/comments` | POST | Adds a blog comment; comment flow can emit Slack notification. |
| `/api/blogs/[id]/transition` | POST | Canonical blog update/transition route; validates permissions and workflow prerequisites, updates with `updated_at` concurrency check, and may emit Slack events. |
| `/api/blogs/import` | POST | Imports blog rows. |
| `/api/blogs/overdue-checks` | POST | Admin-triggered overdue publishing check; updates notification timestamps and emits in-app/activity and Slack events. |
| `/api/dashboard/overview-metrics` | GET | Dashboard aggregate metrics. |
| `/api/dashboard/summary` | GET | Dashboard work summary. |
| `/api/dashboard/tasks-snapshot` | GET | Required-by-me and waiting-on-others snapshot. |
| `/api/events/record-activity` | POST | Persists a unified activity event. |
| `/api/exports/pdf` | POST | Authenticated branded HTML export for client-supplied rows; does not query or reauthorize each row. |
| `/api/ideas/[id]` | DELETE | Canonical idea deletion. |
| `/api/ideas/[id]/delete` | DELETE | Retired compatibility endpoint; returns `410 Gone`. |
| `/api/internal/metrics` | GET | Deprecation-use metrics; currently has no authentication check. |
| `/api/search` | GET | Permission-filtered title search across blogs, social posts, and ideas; max 10 results per group. |
| `/api/social-posts` | POST | Creates a social post and may emit a Slack event. |
| `/api/social-posts/[id]` | DELETE | Deletes an eligible social post; published posts are rejected, related rows cascade. |
| `/api/social-posts/[id]/comments` | POST | Adds social-post comment; may emit Slack notification. |
| `/api/social-posts/[id]/reopen-brief` | POST | Admin reopen/edit path for a locked social-post brief. |
| `/api/social-posts/[id]/transition` | POST | Canonical social workflow transition; validates owner, transition graph, required fields, and concurrency; records activity and may send Slack. |
| `/api/social-posts/overdue-checks` | POST | Admin overdue review/publishing checks; updates reminder timestamps and emits notifications. |
| `/api/social-posts/reminders` | POST | Admin live-link reminders; updates reminder timestamps and emits notifications. |
| `/api/tasks/queue` | GET | Shared-classifier task inputs for My Tasks. |
| `/api/users/integrations` | GET, PATCH | Reads/updates provider-connection status flags. |
| `/api/users/notification-preferences` | GET, PATCH | Reads/updates notification preferences. |
| `/api/users/profile` | PATCH | Updates the authenticated user’s profile/preferences. |
| `/api/users/resolve-names` | POST | Resolves imported/user-entered names to profiles. |

### Workflow

- **Blogs:** `POST /api/blogs` creates a row and assigns initial writer/publisher state. `POST /api/blogs/[id]/transition` is the canonical mutation path. It checks active user permissions, validates fields and status changes, enforces assignment prerequisites, and updates only if the stored `updated_at` still matches the fetched version; a stale update returns `409`. Database triggers derive aggregate status, synchronize date fields, and capture publishing completion time. `blog_assignment_history` records changes.
- **Social posts:** `src/lib/social-post-workflow.ts` defines the transition graph and ownership model. The seven statuses are `draft`, `in_review`, `changes_requested`, `creative_approved`, `ready_to_publish`, `awaiting_live_link`, and `published`. Execution-stage rollbacks to `changes_requested` require a reason; execution-stage brief fields are locked. `published` requires at least one valid public link. The transition API calls the service-only `apply_social_post_transition` RPC, which checks the expected version and persists status/ownership/history atomically.
- **Ideas:** Created/edited through the ideas UI and Supabase tables. Conversion creates/links a blog and updates conversion state.

### Publishing and external integrations

- The app tracks Google Doc URLs and public live URLs; no Google Docs API, CMS, Squarespace, HubSpot, or social-platform publishing API integration was found. Content appears to be written/published externally, with URLs recorded in Relay.
- Google and Slack OAuth are sign-in providers. `user_integrations` stores connection booleans/timestamps; it is not a repository of OAuth credentials.
- Slack notifications are sent via `emitWorkflowSlackEvent()` in `src/lib/server-slack-emitter.ts`, invoking the Supabase Edge Function `supabase/functions/slack-notify/index.ts`. That function posts to a configured Slack channel using a bot token, with webhook fallback. This is notification delivery, not publishing.
- Ask AI calls Gemini when configured and falls back to deterministic workflow guidance; `OPERATIONS.md` documents it as read-only/advisory.
- PDF export returns styled HTML; it does not itself render a PDF file.
- No Vercel cron declaration was found. Overdue/reminder handlers are POST endpoints, but their scheduler/caller is not established by this repo.

## 4. Authentication

- Sign-in uses Supabase Auth through Google OAuth, Slack OIDC (`slack_oidc`), and email/password (`signInWithPassword`); see `src/app/login/login-form.tsx`.
- The login UI says “Use your @sighthound.com account,” but repository code does not visibly enforce that domain. Actual provider/dashboard restrictions are unknown.
- Page auth is handled by `src/middleware.ts` and `src/lib/middleware-auth.ts`: `/api`, `/login`, static assets, and selected prefixes bypass middleware. Other page requests need an `sb-*` cookie, then middleware validates the Supabase user. `ProtectedPage` and server-side session checks also appear in page flows.
- APIs authenticate separately. `src/lib/server-permissions.ts` reads `Authorization: Bearer <Supabase access token>`, verifies it with Supabase, loads an active profile and role permissions, then provides a service-role client for route logic. Most routes use `authenticateRequest()` or `requirePermission()`.
- There is no general-purpose API-key authentication scheme. Supabase anon/service-role keys are server configuration, not caller credentials.
- Exceptions/caveats:
  - `/api/internal/metrics` has no auth check.
  - `/api/ai/assistant` POST requires a bearer token and queries with the caller’s Supabase client/RLS, but request `userId` and `userRole` come from the JSON body; no explicit JWT-subject/body identity comparison was found. The role is also used for rate-limit exemption. Do not reuse this endpoint’s body identity as an MCP authorization source.
  - `/api/search` returns an empty `200` response on authentication failure rather than a `401`.
  - `/api/ai/assistant` GET exposes only endpoint metadata; `/api/ideas/[id]/delete` is retired and returns `410`.

## 5. Configuration and secrets

Names only; no values were inspected or printed.

**Runtime names**

- Supabase: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- App/base URL and runtime: `NEXT_PUBLIC_APP_URL`, `APP_URL`, `VERCEL_URL`, `PORT`, `NODE_ENV`
- Ask AI/Gemini: `GEMINI_API_KEY`, `GEMINI_MODEL`, `ASK_AI_COMPLEX_MODEL`, `ASK_AI_FALLBACK_MODEL`, `ASK_AI_GEMINI_TIMEOUT_MS`, `ASK_AI_RATE_LIMIT_PER_MINUTE`, `ASK_AI_DISABLE_CACHE`, `ASK_AI_REQUIRE_GEMINI`
- Slack: `SLACK_BOT_TOKEN`, `SLACK_WEBHOOK_URL`, `SLACK_MARKETING_CHANNEL`
- Build-generated: `NEXT_PUBLIC_GIT_COMMIT`

**Import, test, and operations names**

- `IMPORT_CREATED_BY_USER_ID`, `LEGACY_CALENDAR_SHEET`, `LEGACY_START_YEAR`, `LEGACY_XLSX_PATH`, `CI`
- `PLAYWRIGHT_BASE_URL`, `WORKFLOW_UI_BASE_URL`, `WORKFLOW_UI_STORAGE_STATE`, `WORKFLOW_UI_ALLOWED_ORIGIN`, `WORKFLOW_UI_POST_ID`, `WORKFLOW_UI_EXPECTED_DATE`
- `SUPABASE_TEST_EMAIL`, `SUPABASE_TEST_PASSWORD`
- `WF_DISPOSABLE_DB_CONTAINER`, `WF_ALLOW_MUTATIONS`, `WF_A_ORIGIN`, `WF_A_DISPOSABLE`, `WF_A_NOTIFICATIONS_ISOLATED`, `WF_A_ACTOR_<NAME>`, `WF_A_RECORD_<NAME>`, `WF_A_SUPABASE_ORIGIN`, `WF_A_PUBLIC_KEY`, `WF_ALLOWED_STAGING_ORIGINS`, and the corresponding `WF_B_*` variables used by the differential runner.

## 6. MCP integration points

- A Next.js App Router endpoint would fit at **`src/app/api/mcp/route.ts`**. Since middleware explicitly bypasses `/api`, the MCP handler must authenticate every request itself.
- Existing reusable pieces:
  - `authenticateRequest()` / `requirePermission()` in `src/lib/server-permissions.ts` for Supabase bearer-token validation and permission loading.
  - `BLOG_SELECT_*`, `normalizeBlogRow(s)`, and date helpers in `src/lib/blog-schema.ts`.
  - `TRANSITION_GRAPH`, ownership, required-field, and lock helpers in `src/lib/social-post-workflow.ts`.
  - Task classifier inputs and current queue/snapshot logic in `src/lib/server-task-classification-inputs.ts` and the dashboard/task routes.
  - Supabase browser reads currently demonstrate the record projections and joins, but browser-only code should not become the MCP service layer without server-side authorization.
- There are **no blog or social-post GET collection/detail APIs** to reuse. The UI reads those records directly from Supabase under RLS; `/api/search` is title-only and is not a sufficient content-read API.
- For a read-first MCP, expose narrowly scoped read tools and bind each request to an authenticated user. Prefer a per-user OAuth/token bridge to Supabase or a carefully designed server route that performs explicit per-record authorization. `authenticateRequest()` returns a service-role client, which bypasses RLS; do not treat authentication alone as authorization and do not expose a shared privileged DB credential to the MCP client.
- Avoid transition, overdue-check, reminder, import, delete, wipe, and comment endpoints as “reads”: they mutate records, activity/reminder state, or may trigger Slack/in-app notifications.
- Existing Ask AI rate limiting is an in-memory sliding window with a telemetry-based reseed; its response cache is explicitly per-worker and non-distributed. Do not rely on either as a global MCP rate limit or shared state.

## 7. Gaps and caveats

1. **Unauthenticated internal metrics:** `src/app/api/internal/metrics/route.ts` says “Not for external consumption” but its handler has no authentication.
2. **Inbox likely fails silently:** `src/app/inbox/page.tsx` fetches `/api/dashboard/tasks-snapshot` and `/api/activity-feed` without forwarding a bearer token. Those handlers require one, and the page treats non-OK responses as missing data, which can appear as empty tabs.
3. **Overdue schema drift:** blog overdue checks query `blogs.last_publish_overdue_notification_at`; social overdue checks query `last_review_overdue_notification_at` and `last_publish_overdue_notification_at`. These columns were not found in tracked migrations. Requests may fail unless the deployed DB has out-of-repository schema changes.
4. **Search uses an untracked table name:** `/api/search` queries `ideas`, while tracked schema/types use `blog_ideas`; query errors are suppressed into empty results. No matching view was found in tracked migrations/types.
5. **Ideas `updated_at` mismatch:** the tracked `blog_ideas` migration/model has no `updated_at`, but Ask AI entity loading and global search select/order by it. Those idea queries may fail unless the deployed DB has an additional column.
6. **Ask AI request identity is caller-supplied:** POST uses the bearer token for RLS queries, but `userId`/`userRole` in its request body are not visibly bound to the token subject. In particular, body role affects the admin rate-limit exemption.
7. **PDF export relies on caller filtering:** `POST /api/exports/pdf` authenticates the caller but intentionally does not re-query rows or verify row-level access; the caller must send only permitted records.
8. **No verified scheduler or live config:** the repo does not show Vercel cron definitions or establish deployed Vercel/Supabase dashboard settings, current live schema, or whether this branch matches the deployed version.
9. **Model/schema drift:** some TypeScript nullability and migration constraints differ (for example `display_published_date`); social-post and idea schemas have undergone multiple additive migrations and compatibility fallbacks. Check the live schema before depending on optional columns.
10. **No blog content revision history:** history tables record workflow/activity events, not article body versions. Google Docs content is outside the app’s database.

### Five facts to know before adding a safe, read-first MCP

1. Content is in Supabase; blog article bodies remain external, linked by `google_doc_url`.
2. `/api` bypasses middleware, and current API auth is Supabase Bearer-token based; a new MCP route needs its own explicit auth and per-record authorization.
3. There are no blog/social GET collection or detail APIs; the UI currently reads those tables directly under RLS.
4. Workflow mutations can update history and emit notifications/Slack; reminders and admin routes are not safe reads.
5. The tracked schema and source already have notable drift (overdue columns, idea table/`updated_at`, and Ask AI identity handling), so verify the live database and close these gaps before building MCP read tools.
