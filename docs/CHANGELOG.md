# Documentation Changelog

Tracks changes to authoritative documentation under `docs/` and repo-root docs. Code changes are tracked in Git history; this log captures doc-level decisions, supersessions, and policy shifts.

Newest entries first.

## 2026-12-24

### Changed — `AGENTS.md`, `SPECIFICATION.md`, `README.md`, `OPERATIONS.md`, `HOW_TO_USE_APP.md`, `/resources`, `public/relay-user-guide.md`

- Converting an idea fills the date and product from its text; `Smart Convert` replaces the two convert buttons (`POST /api/ideas/[id]/prefill`) with the text reader as fallback. The New Blog form now honours the day picked on the Calendar.

## 2026-12-16

### Changed — Social Posts row menu, dashboard counts

- Social Posts ⋯ menu (table and board) now has View, then a divider, then Delete in red. Rows still open on click.
- Fixed: the table ⋯ menu was clipped by its cell and never visible; it now closes on outside click or Escape.
- Social post panel: "Work in Full View" no longer wraps; buttons drop below the title on narrow screens.
- Dashboard overview numbers count up once when loaded (off under reduced motion).

### Changed — `docs/DESIGN_TOKENS.md`

- Documented the four shared transitions: menu growth, segmented pill glide, loading-to-content fade, busy button label.

## 2026-12-09 (walkthrough fixes)

### Changed — `HOW_TO_USE_APP.md`, `/resources`

- Dashboard "Published last 7 days" counts blogs, refreshed blogs and social posts and uses the same publish date as its rows; "Awaiting live link" is counted by status.
- Live links are checked when saved, with a plain reason. Missing blogs/posts say so instead of "try again".
- Blogs list defaults to Include Unpublished; dashboard table defaults to open work by scheduled date; Inbox is in the sidebar; the bell lists every unread item; stage-change notifications default off (migration `20261210120000`).
- Ask AI basic view answers "what is X working on?", counts "waiting on you" like My Tasks, shows billing reasons to admins only (plus one bell notice a day), and keeps focus in the input.
- Calendar: full title on hover, Week shows its date range, phones open on Stream. Settings: Danger Zone last; Create User defaults to viewer.
- `/resources` links the detailed user guide (`public/relay-user-guide.md`).

## 2026-12-09 (login PR leftovers)

### Changed — `SPECIFICATION.md`, `OPERATIONS.md`

- Ported from the old login PR #14: middleware fails closed when Supabase env vars are missing and only a real session cookie passes the first gate; admin-set passwords need 12+ characters with mixed character types. Dropped as redundant or risky: client domain check, `/auth/callback` route, lockout. PR #18 docs were already on main.

## 2026-12-09

### Changed — `OPERATIONS.md`

- Bell read and cleared state now follows the person across tabs and devices (stored on `user_notifications`).

### Changed — `OPERATIONS.md`

- Notification bug fixes: no duplicate bell entries (double save guarded, status names shown), alerts for blogs created already assigned or part-way and for "Reassign User Work", assigned-alert replays blocked, Slack cards refresh after silent edits and show deletions, bulk edits notify only real changes, the master toggle keeps per-type choices.

### Changed — `AGENTS.md`, `SPECIFICATION.md`, `HOW_TO_USE_APP.md`, `/resources`

- Bug hunt fixes: global search (every word must match, any order; ranked; each kind keeps slots; converted ideas open their blog; `?focus=` on Ideas), Ask AI next-stage gate / who acts now / lateness, whole manual given to Ask AI, URL and prompt-injection guards.
- User Manual: added Search, Ideas and Ask AI sections (page and `HOW_TO_USE_APP.md`); Ask AI no longer documented as available on idea pages.

### Changed — `SPECIFICATION.md`, `OPERATIONS.md`, `HOW_TO_USE_APP.md`, `/resources`

- Account journey: quick view is recorded (migration `20261209120000`), expires after 2 hours and no longer signs the viewed person out everywhere; admins can deactivate and reactivate accounts in Settings and see each person's roles and status; a new viewer sees a read-only note and admins are notified on their first sign-in; the roles API refuses an empty list; "Connected" needs a linked account; one login is recorded per person per tab.

### Changed — `HOW_TO_USE_APP.md`, `/resources`, `SPECIFICATION.md`

- Workflow bug hunt fixes: stale saves refused on blog and social post pages (409 / conflict message, no more silent overwrite or undo); double-click create guards; Google Doc required to complete writing from every screen (Claude connector exempt) and clear errors for the live URL; reviewers can send publishing back; dashboard "Awaiting Live Link" matches its lens; "Complete Required Fields" lists the Canva link; lock wording matches who is locked out. Manual, in-app manual and spec updated.

## 2026-12-07

### Changed — `SPECIFICATION.md`, `OPERATIONS.md`

- New accounts start as read-only `viewer` and sign-up data can no longer set a role (migration `20261207160000`, applied to production). Corrected the domain-rule migration number to `20261125130001`.

### Changed — `AGENTS.md`, `SPECIFICATION.md`, `HOW_TO_USE_APP.md`

- Ask AI: email addresses removed from facts; the no-model workspace answer lists waiting-on-you and overdue items; workspace answers link to the records they name.

## 2026-12-07
### Changed — `OPERATIONS.md`, `HOW_TO_USE_APP.md`, `/resources`

- Bell notifications now reach the assignee; Slack mute is admin-only and records who.

### Changed — Slack alerts (`AGENTS.md`, `OPERATIONS.md`, `SPECIFICATION.md`, `HOW_TO_USE_APP.md`)

- New alert defaults, admin Slack settings, per-item mute, threads, quiet hours, weekday overdue digest; `slack-notify` now needs a shared secret. The reminder and overdue-check routes were removed.

### Changed — `HOW_TO_USE_APP.md`, `/resources`, `SPECIFICATION.md`, `OPERATIONS.md`

- User manual (file and in-app page): "Start here by role" quick links; Viewer can use Ask AI and edit their own settings; reviewer rule also applies when the reviewer changes; no reassign-and-approve in one save; publishing can't start before writing completes; CardBoard drop rules; Calendar rescheduling (confirm, past-date warning, Undo, refused when the blog changed meanwhile, published blogs keep their date); Dashboard bulk edit (per-blog checks, one Slack summary); "If a page won't open" help (network blocking `*.supabase.co`); Slack alert format; MCP section rewritten for read and write tools. Blog detail section order corrected.
- `SPECIFICATION.md` §4, §5 Calendar, §6, §16, §18: transition route `notify` / `expected_updated_at` / date-only calendar permission, publishing-before-writing refusal, stored-owner self-review check, `PATCH /api/blogs` bulk edit, `blogs_bulk_updated` Slack event, middleware `getAll`/`setAll` invariant, view-only self-service routes, Ask AI identity from the verified profile, MCP search and assignment rules.
- `OPERATIONS.md` §7 and §13: edge-function deploy order for new Slack events; troubleshooting entry for a network that blocks Supabase and for refresh storms.
- `OPERATIONS.md` §3: new "Calendar rescheduling (live check)" procedure and the 2026-12-07 production result on the test blog (confirm, past-date warning, save, Undo, overwrite refusal, restore all passed; drag itself not exercised). Manual, `/resources` and spec updated for the follow-ups: Undo message stays 5 seconds, conflict offers `Refresh`.
- Background: the 2026-12-07 live navigation failure was a network blocking `*.supabase.co` plus the middleware cookie-chunk bug that made it worse; both are now documented.

## 2026-12-02

### Changed — `AGENTS.md`, `SPECIFICATION.md`, `HOW_TO_USE_APP.md`

- Ask AI contract: colleague-style voice (answers up to 900 characters, list lines, temperature 0.4, `today` in the snapshot); HTTP 402 reported as depleted credits; Gemini answers render as a plain message and deterministic fallback answers carry an "AI model isn’t available" notice.
- Ask AI conversation: optional `history` request field (max 4 turns), thread view with follow-up input, "Start over" replaces "Ask another question"; follow-ups skip the response cache.
- Ask AI workspace scope is now team-wide (was the caller's own items, cap 25): 40-item cap, named `waitingOn`, date-only overdue, no raw status keys or user ids in the snapshot.

## 2026-11-25

### Changed — `SPECIFICATION.md`, `OPERATIONS.md`

- §16 auth: middleware keeps the OAuth `code`/`error` params on the `/login` redirect (the cause of Google/Slack sign-in silently failing); only `@sighthound.com` accounts may sign in (trigger `enforce_sighthound_email_domain`, migration `20261125130001`, applied to production); AuthProvider loads once per access token.
- §4 blog workflow: documented the corrected `overall_status` derivation (migration `20261125131000`, applied to production), the "Publishing" display rule, and the Reviewing column rule.
- `OPERATIONS.md` §13: new troubleshooting entry for a sign-in that returns to `/login` with `?error=`.
- Dashboard config done outside the repo: Supabase redirect allow-list gained `https://sighthound-content-ops.vercel.app/**`; the Slack app was reinstalled to apply pending scope changes.

## 2026-11-15

### Added — `DESIGN.md` (repo root) and `docs/audits/impeccable-trial-2026-11/`

- Added `DESIGN.md`, a generated summary of the app's visual system. It defers to `design-system/`, which remains the authority.
- Added the Impeccable trial reports (critique and audit for home and My Tasks) and a comparison with `app-craft-audit`. Source-only review; the app was not rendered.

## 2026-11-14

### Added — `AGENTS.md` (repo root)

- Added **Task-Focused Review and Commit Gate**, **Priority Graph and Two-Node Scope Limit**, and **Concise Communication and Planning** agent rules.
- Adapted to this repo: high-risk surfaces name auth, permissions/RLS, migrations, status transitions, destructive operations, service-role access, and Slack/Edge/MCP integrations; documentation guidance points to the existing Documentation Update Rule and root-doc conventions instead of Astro/Starlight.

### Changed — `CLAUDE.md` (repo root)

- Added an Agent Workflow Rules pointer to the new `AGENTS.md` sections.
- Replaced the stale "no automated tests" note with a required-checks-by-change-type table and test commands.

### Changed — `AGENTS.md` Delivery Quality Gate

- `supabase db push` now requires explicit user approval and must not use `--yes`; removed the duplicated item.

## 2026-10-01

### Added — `docs/blog-writing-instructions.md`

- Added a practical public-blog playbook for Sighthound and Redactor writers, including domain selection, editorial workflow, post structure, SEO, citations, resource links, and a pre-publish checklist.
- Documented precedence between the canonical style guide, current marketing positioning, product reality, and dated internal ledgers; flagged known claim conflicts and the style guide’s word-count inconsistency.
- Dated mutable product and roadmap guidance to the October 1, 2026 snapshot and require re-verification before publication.

### Changed — `AGENTS.md` (repo root)

- Indexed the blog-writing playbook under content authoring authority and clarified that it supplements the canonical style guide.

### Updated — `docs/blog-writing-instructions.md`

- Added a scoped Sighthound/Retriever overlay from the supplied October 2026 instructions while retaining the dual-domain style-guide authority and identifying internal source versions that still require verification.
- Tightened Retriever/ALPR+ naming, metrics, demo/API, roadmap, escalation, customer-story, competitor/partner, responsible-use, CTA, citation, and visual-asset guardrails; removed the unapproved case-study link and ALPR figures.
- Added concise guardrails for the queued Sighthound ALPR topics and expanded the pre-publish checklist.

## 2026-06-12

### Changed — Repository restructure (docs/archive convention)

- Moved 43 historical root reports (sprints, phases, governance, audits, fix logs, AI-assistant history, design history) into flat `docs/archive/` with an index `docs/archive/README.md`. Three space-named files renamed to kebab-case (`ai-assistant-mvp-spec.md`, `ai-assistant-premium-ux-upgrade.md`, `phase-0-deterministic-workflow-intelligence.md`).
- Moved 10 historical completion docs from `docs/` into `docs/archive/`.
- Moved root `audits/` audit kit to `docs/audits/app-audit-2025/` (self-contained, `__dirname`-relative).
- Moved `critical-data/` to `data/legacy-import/`; updated the default path in `scripts/import-legacy-xlsx.mjs` (env override `LEGACY_XLSX_PATH` unchanged).
- Untracked generated `reports/` output and gitignored `/reports/`; archived the superseded `/login` autoresearch program (`program 2.md` → `docs/archive/autoresearch-program-login-bundle.md`).
- Added `Repository structure` section to `README.md` and layout conventions to `AGENTS.md`. Canonical root docs and all runtime/CI paths unchanged.

## 2026-04-22

### Added — `docs/content-style-guide.md` (v2026.04)

- New dual-domain content style guide for `www.sighthound.com` and `www.redactor.com`.
- **Supersedes** the prior Google Doc "Sighthound Content Style Guide" (pre-2026). The Google Doc is deprecated and should be marked as such by whoever owns the Drive; this file is the single source of truth going forward.
- Covers both domains and all product lines: Sighthound Redactor, ALPR+, Vehicle Analytics (MMCG), Compute, and Cloud API / SDK.
- Introduces mechanical rules replacing aspirational guidance: banned-word list, banned structural patterns, mandatory post anatomy (TL;DR + Key Takeaways + Q&A H2s), entity-density SEO, primary-source citation requirements, named-author E-E-A-T requirements, product-specific CTAs, cross-domain linking rules, and a pre-publish checklist.
- Owned by **Content Relay**; operational alerts go to Slack `#content-ops-alerts`.

### Added — `docs/content-relay/exceptions.md`

- Empty exceptions log referenced from the style guide §24.
- All style-guide exceptions must be granted in writing, per post, and logged here.

### Added — `docs/CHANGELOG.md`

- This file. Documentation-level changelog.

### Changed — `AGENTS.md` (repo root)

- Added a "Content authoring authority" block under the existing authoritative-documentation list, pointing to the new style guide, exceptions log, and this changelog.
