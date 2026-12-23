# Content Relay — User Manual

## Quick links
- [Dashboard](/dashboard)
- [My Tasks](/tasks)
- [Inbox](/inbox)
- [Blogs](/blogs)
- [Social Posts](/social-posts)
- [Ideas](/ideas)
- [Calendar](/calendar)
- [CardBoard](/blogs/cardboard)
- [Settings](/settings)
- [Permissions](/settings/permissions) (admins)
- [User Manual page](/resources)

### Start here by role
- **Writer:** [My Tasks](/tasks) → open your blog → [Blog pipeline](#4-blog-pipeline) for the writing stages; plan dates in [Calendar](/calendar).
- **Publisher:** [My Tasks](/tasks) → `Required by me` shows blogs ready to publish → [Blog pipeline](#4-blog-pipeline) for the publishing stages.
- **Editor / Reviewer:** [My Tasks](/tasks) → `Required by me` shows drafts and social posts waiting for your review → [Roles](#2a-roles-and-what-each-can-do) for who may approve.
- **Admin:** [Dashboard](/dashboard) for triage and bulk edits, [Settings](/settings) for users, [Permissions](/settings/permissions) for role toggles.
- **Viewer:** [Dashboard](/dashboard), [Blogs](/blogs), [Social Posts](/social-posts) and [Calendar](/calendar) to read; [Settings](/settings) for your own profile.
- **Something won't load?** See [If a page won't open or keeps loading](#8a-if-a-page-wont-open-or-keeps-loading).

## 1) What this app does
Content Relay is a stage-based content operations app with two tracks: Blogs and Social Posts. It moves work from intake to published output with explicit ownership, required-field gates, and clear handoffs.

### The two tracks
| Track | What it manages | End state |
|---|---|---|
| Blogs | Writing and publishing workflow | Published blog |
| Social Posts | Creative, review, publish, live-link proof | Published social post with valid live link |

## 2) Key concepts and ownership
| Term | Meaning |
|---|---|
| Stage | Current workflow state |
| Gate | Required fields/conditions before transition |
| Handoff | Ownership transfer between actors |
| Terminal stage | Completed state with no active owner |

Ownership rule:
- Work stage = execution owner acts
- Review stage = reviewer acts
- Terminal stage = done

## 2a) Roles and what each can do
Your role decides which buttons you see. If an action is missing or greyed out, it usually means the work is not assigned to you at that stage.

| Role | What it is for |
|---|---|
| Writer | Creates blogs, ideas and social posts. Writes, then sends their own draft for review. |
| Publisher | Publishes approved blogs: starts publishing, sends it for review, marks it published. |
| Editor | Reviews other people's work: approves it or sends it back. Can be chosen as the reviewer on a social post. |
| Admin | Everything above, plus users, assignments and settings. |
| Viewer | Read-only. Can open and read everything and use Ask AI, but cannot create, edit, comment or delete. Can still update their own profile, timezone and notification settings. |

Rules that apply to everyone:
- A new account (first Google or Slack sign-in) starts as **Viewer**. An admin gives it a working role in Settings.
- One person can hold several roles, for example Writer and Editor, and gets what each role allows. Viewer is the exception: it is never combined with another role.
- Only the person assigned to a stage moves it forward. The assigned writer moves the writing stage; the assigned publisher moves the publishing stage.
- Nobody reviews their own work. Approving or sending back is done by an editor or an admin who is not the person who did the work. Reassigning a blog and approving it in the same save is refused, so you cannot hand your own draft to someone else and approve it.
- On social posts, the person assigned at the current stage acts. The reviewer must be an editor or an admin, both when the post is created and when the reviewer is changed later. A Viewer cannot be given work.
- Admins can step in on any stage when work is stuck.

When someone becomes a Viewer, their unfinished blogs and active social posts move to the admin who made the change, who can then reassign them.

When an account is set to inactive, it can no longer sign in, and its open work moves the same way. Admins do this in Settings → User Directory → Edit → Account status (Active or Inactive); setting it back to Active lets the person sign in again. The directory shows each person's roles and status. You cannot deactivate your own account.

A new person who signs in for the first time can only read until an admin gives them a role, and sees a note saying so. Admins get a bell notice the first time that happens.

Quick view (Settings → Administration) lets an admin see the app as a team member. Everything done during it is saved as that person, so use it to look, not to edit. Starting and ending it is recorded in Activity History as "Viewed As Team Member". Signing out during quick view only ends that session; it does not sign the person out elsewhere. A forgotten quick view expires after 2 hours.

Need a different role or a reassignment? Ask an admin.

## 3) Social post pipeline
| Status | Owner | Required action |
|---|---|---|
| Draft | Assigned to | Complete essentials and submit for review |
| In Review | Reviewer | Approve or request changes |
| Changes Requested | Assigned to | Apply changes and resubmit |
| Creative Approved | Reviewer | Confirm handoff to execution |
| Ready to Publish | Assigned to | Publish post |
| Awaiting Live Link | Assigned to | Submit live-link proof |
| Published | Terminal | Done |

Mandatory gates:
- Required details must contain valid values, not just be filled in. Correct invalid values before moving to the next stage.
- Social post creation in `Draft`: Product, Type, Assigned to, Reviewer
- Optional at create: Title, Platforms, Scheduled date, Associated blog
- If Title is left empty at create, the app saves it as `Untitled social post`
- `Draft → In Review`: Product, Type, Canva URL
- Execution transitions: Product, Type, Canva URL, Platforms, Caption, Scheduled Publish Date
- `Awaiting Live Link → Published`: at least one valid public live link
- Before a handoff, assign the person responsible for the next stage. Missing assignments block progression.
- Save an HTTPS live link for the matching LinkedIn, Facebook, or Instagram platform before marking Published. Platform homepage URLs and links containing login credentials are not accepted. Confirm the post is publicly accessible yourself; the app does not fetch it.
- A published post must retain at least one valid live link. Save a valid replacement before removing or invalidating its last valid link.
- In Social Posts list view, `Delete Selected` processes selected posts in one batch and shows a single summary (deleted, skipped published, and failed if any).

Rollback rule:
- If a concurrent modification is reported, refresh the post, review its current status and details, then retry. A successful handoff saves the new status and responsible person together.
- Execution rollback to `Changes Requested` requires a non-empty reason.
- If someone else changed the post since you opened it (another tab, another person), saving or moving it is refused with "This post changed since you opened it". Your edits stay on screen; use `Reload`, then re-apply them.
- In Ready to Publish and Awaiting Live Link, brief details are read-only for everyone, including admins. This includes caption, scheduled date, and associated blog. Ask an admin to use Edit Brief/Reopen before editing; reopening returns the post to Creative Approved.

Flow:
`Draft → In Review → (Changes Requested ↔ In Review) → Creative Approved → Ready to Publish → Awaiting Live Link → Published`

## 4) Blog pipeline
| Stage | Owner | Required action |
|---|---|---|
| Not Started | Assigned Writer | Start writing work |
| Writing in Progress | Assigned Writer | Draft and refine content |
| Awaiting Writing Review | Reviewer | Review writing and approve or request revision |
| Needs Revision | Assigned Writer | Address revision notes and resubmit |
| Writing Approved | Handoff point | Transfer execution to publishing |
| Publishing in Progress | Assigned Publisher | Execute publishing prep |
| Awaiting Publishing Review | Reviewer | Validate readiness |
| Approved for Publishing | Assigned Publisher | Complete final publish action |
| Published | Terminal | Done |

Key rule:
- Publishing completion should not bypass writing completion and review checkpoint.
- Publishing cannot start while writing is still open. Complete writing first; the app then starts the publishing stage for the assigned publisher.
- Completing writing needs the Google Doc link, and completing publishing needs the live URL. Every screen (blog page, My Tasks, Dashboard, CardBoard, bulk edit) checks this and says what is missing. Drafts created or moved through the Claude connector may skip the Google Doc.
- Awaiting Publishing Review can be approved or sent back: the reviewer (an editor or admin who is not the publisher) uses `Send Back for Changes` on the blog page to return it to `Publishing in Progress`.
- If someone else changed the blog since you opened it, your save is refused with "This blog changed since you loaded it. Refresh and try again." instead of overwriting their change. Reload and re-apply your edit. This applies to the blog page, My Tasks, the Dashboard panel, CardBoard and the Calendar.
- If Actual Published Date is empty, it is auto-captured when publishing is marked complete.
- Role nouns (`Writer`, `Publisher`, `Reviewer`) only appear when labeling a specific user acting in that role; stages and statuses use the pipeline nouns `Writing` / `Publishing`.
- The Blogs list, the blog page and the Dashboard all show `Publishing` once a publisher has started, until the blog is published.

### CardBoard (blog pipeline board)
[CardBoard](/blogs/cardboard) shows every blog as a card in five columns: `Idea`, `Writing`, `Reviewing`, `Publishing`, `Published`. Drag a card to move it. The same rules apply as on the blog page:
- Dropping a card from `Writing` on `Reviewing` submits the draft for review. Dropping a later card on `Reviewing` sends it back for revision.
- Dropping a card back in its own column does nothing.
- Moving to `Publishing` completes writing and starts publishing for the assigned publisher.
- If a move is not yours to make, the board says so and nothing changes.

## 5) Daily execution rhythm
1. Open [My Tasks](/tasks)
2. Execute `Required by me`
3. Validate required fields/checklists
4. Transition when target-stage gate is satisfied
5. Track blockers in `Waiting on Others`

What “explicit updates” means:
- Admins see work under `Required by me` only when they own its current social stage. The ability to override a transition does not make someone else's task theirs.
- Stage reflects true progress
- Rollback includes reason
- Publish includes required proof/link data

## 6) Visibility tools
| Tool | What it shows | When to use |
|---|---|---|
| [My Tasks](/tasks) | Assigned work + blocked handoffs (from unified server queue) | Daily execution |
| [Dashboard](/dashboard) | Cross-content queue health + server-backed overview cards | Triage and prioritization |
| [Inbox](/inbox) | Unified view of what's required of you, what's waiting on others, and recent activity | Quick triage across blogs and social posts |
| [Calendar](/calendar) | Scheduled workload by date | Planning and sequencing |
| Notifications | Assignment and stage updates | Respond to change quickly |

Inbox page basics:
- Three tabs: `Required` (action needed by you), `Waiting` (action owned by others), `Activity` (most recent state changes across blogs and social posts).
- Reads from the same server queue used by My Tasks and the dashboard snapshot, so counts stay aligned.
- Each row deep-links to the underlying blog or social post detail page.
- Archive/snooze are not available yet; dismiss an item by acting on it or waiting for its state to change.

Planned ideas on the Calendar:
- Ideas with a planned date that are not blogs yet show on that day with a dashed outline and an `Idea` label, after the day's blogs and social posts. Click one to open it on the Ideas page.
- The `Planned Ideas` button next to `Blogs` and `Social Posts` hides or shows them. They are on by default. `My tasks` scope shows ideas planned for you or added by you.
- Planned ideas cannot be dragged, and are not included in the calendar export. Once an idea is converted, its blog takes its place.

My Tasks by publish date:
- Above the table, `By publish date` splits your tasks into `Overdue` (before today), `This week`, `Next week`, `Later` and `No date`, each with a count. The counts always add up to the full list.
- Click a group to hide or show it. `Later` starts hidden so far-off work does not bury this week's; `Show all` brings everything back. Opening My Tasks from a home tile shows every group, so the list matches the tile's count.
- Weeks follow your own time zone and week start from [Settings](/settings). A blog is grouped by its publish date, not by when writing should start.

Rescheduling on the Calendar:
- Drag a blog to another day, or use `Reschedule` in its side panel. A confirmation asks before anything changes, and warns when the new date is in the past.
- After a move, the message `Moved to <date>` has an `Undo` button that puts back both the scheduled and target dates. The message stays 5 seconds; keep the mouse over it to keep it open.
- Moves save through the same checks as the blog page. If someone else changed the blog since your calendar loaded, the move is refused with `This blog changed since you loaded it. Refresh and try again.` Click `Refresh` in that message to reload the calendar, then move it again.
- Published blogs keep their date: they cannot be dragged or rescheduled from the Calendar. Change the display date on the blog page instead.
- Social posts cannot be dragged on the Calendar yet; change their scheduled date on the post.

Calendar overview and top navigation:
- Three view modes are available via the mode toggle: `Month` (default tile grid), `Week` (expanded tile grid), and `Stream` (spreadsheet-style infinite weeks).
- `Stream` mode shows each week as compact rows: day numbers on top, then one row per site (`SH`, `RED`) with blog titles placed in their scheduled-day column. Legend toggles add `SH SOC` / `RED SOC` rows for social posts.
- Use `Load earlier weeks` / `Load later weeks` at the top/bottom to extend the visible range; your scroll position is preserved when loading earlier. Click a title to open the detail drawer. Press `S` to switch to Stream mode.
- `Overview` includes scheduled items from previous month, current month, and next month.
- Status pills use one normalized language/color system for mixed blog/social rows (`In Progress`, `In Review`, `Ready`, `Awaiting Live Link`, `Published`, `Changes Requested`).
- Overview row titles are single-line truncated with full-title tooltip on hover.
- Unscheduled cards with zero items no longer show expand chevrons and display passive empty-state copy (`No unscheduled blogs`, `No unscheduled social posts`).
- Top calendar controls are organized in two compact horizontal rows:
  - **Row 1** (navigation): Month label (left), navigation cluster with `← Prev`, `Today` (highlighted), `Next →` (center), `Today · <date>` chip (center-right), and `Month/Week` toggle (right)
  - **Row 2** (filters): `View` dropdown, `Blogs`/`Social Posts` content toggles, and `Assigned to` user selector
- Legend filters (SH Blog, RED Blog, SH Social, RED Social) and active filter pills appear directly below the weekday header row
- The `This Week` summary card is intentionally removed to reduce visual density.
- Day headers no longer show item count badges (reduced clutter), and month view applies a subtle current-week background band.
- The top header no longer repeats timezone/week-start text, and top controls use neutral labels (no role-heavy wording).
- Active filter pills are hidden completely when there are no active filters (no reserved blank row).
- Top controls use a single outer container with lighter inner separation (reduced border noise).
- Calendar event cards now show one metadata line by default; secondary details remain in hover tooltips.
- Unscheduled zero-count states are muted single-line messages without extra box chrome.

Home page consistency rule:
- The top standup cards and `My Tasks Snapshot` use the same assignment/action-state model.
- If a review assignment appears under `Required by me`, the matching status count should also be reflected in the standup cards.
- If you are associated to the same blog in multiple ways, `Required by me` takes precedence over waiting-state classification.
- Social task ownership checks use the current assignee model first and fall back to legacy owner columns when required for compatibility.
- Dashboard overview social counts follow the same compatibility fallback so social work does not disappear from overview cards if ownership columns are temporarily unavailable.
- Dashboard cards and snapshots are optimized for a fast, smooth experience and refresh seamlessly in the background as you move through the app.

### Dashboard filtering (quick use)
- Start with `Lens` for common triage views:
  - `All Work`
  - `Needs My Action`
  - `Awaiting Review`
  - `Ready to Publish`
  - `Awaiting Live Link`
  - `Published Last 7 Days`
- Use `Save current lens` to pin frequently used lenses under `Lens shortcuts`.
- Use compact default filters for quick narrowing: `Content Type`, `Status`, `Assigned to`, `Site`.
- Filter option labels include contextual counts so you can preview result size before selecting.
- Open `More filters` only when needed for delivery and detailed blog/social workflow filters.
- Advanced filters are context-aware:
  - Blog advanced filters affect only blog rows.
  - Social advanced filters affect only social rows.
- Search applies a short debounce so filtering stays smooth while typing on larger datasets.

### Dashboard bulk edit
- Select blogs with the row checkboxes, choose a writer, publisher, writing status or publishing status, and confirm in the preview.
- Each blog gets the same checks as a single edit. If some blogs can't take the change, the rest are saved and the message says how many were not updated and why.
- Slack gets one summary message for the whole bulk edit, listing the blogs and what changed, instead of one message per blog.

### Detail page section order
Blog detail views (`Jump to` links):
1. `Details`
2. `Workflow`
3. `Comments`
4. `Assignment & Changes`

Social post editor views:
1. `Setup`
2. `Assignment`
3. `Associated Blog`
4. `Write Caption`
5. `Review & Publish`
6. `Comments`
7. `Current Snapshot`
8. `Checklist`
9. `Assignment & Changes`

Naming rule:
- Social post history sections must use `Assignment & Changes` (not `Activity`).

Shared detail-page usability helpers:
- Top `Next Action` strip shows the primary action, current/next owner, and readiness hints.
- `Jump to` links let you jump directly to major sections.
- Save state is explicit: `Unsaved changes` vs `All changes saved`.
- `Assignment & Changes` is grouped by day for easier scanning.
- Responsive right rail behavior is consistent on both detail pages:
  - `lg` and above: right rail is visible and sticky.
  - Below `lg`: right-rail cards move into the main vertical flow (no side column).
- Keyboard shortcuts for detail pages (jump to next required field, run primary action) are documented only in the shared shortcuts modal (profile menu → `Shortcuts`). Main pages no longer print key combos inline.

## 6a) Search
Search is the **Search** button in the top bar. It finds blogs, social posts and ideas by title, plus pages and commands.
- Type at least two characters. Every word you type must appear in the title, in any order; extra spaces, commas and quote style (straight or curly) don't matter.
- Results are ranked: titles that start with your words first, then titles where a word starts with them, then the rest. Blogs, social posts and ideas each keep a few slots, so a long list of blogs doesn't hide a matching post. At most 15 results show.
- Pick a result to open it. An idea that has become a blog opens that blog; an idea that is still open opens the Ideas page scrolled to it.
- It does not search comments, owners or statuses. Use the Dashboard filters for those.
- The Search button also lists the keyboard shortcuts through its **Shortcut** link.

## 6b) Ideas
[Ideas](/ideas) is where content starts: capture a topic, then turn it into a scheduled blog or a social post.
- **Quick capture** at the top saves a title in one step; **New Idea** adds the site, a description and the kind (**New** content, or a **Refresh** of an already published blog).
- Each idea shows its comments and references. **Edit Idea** changes it.
- **Plan an idea (optional):** in **New Idea** or **Edit Idea**, set a **Planned date** (the day it should publish) and a **Planned writer**. The idea's creator and admins can set or change them. A planned idea shows on the [Calendar](/calendar) for everyone. Planning sends no alerts and does not put anything in the writer's My Tasks; it becomes their task when the idea is converted to a blog.
- An idea whose planned date has gone by shows a red **Past date** mark on the Ideas page and the Calendar. Nothing else happens: move the date, convert the idea, or leave it.
- **Smart Convert** opens a menu: pick **Blog** or **Social Post**. The new form is filled in with what the idea says: title, site (blogs), product (social posts), scheduled date, and the description as the first comment. You fill in the rest; nothing is saved until you create.
- On a blog, the date comes from the idea's **Planned date** and the writer from its **Planned writer** (when you may assign writers). Without a planned date, the date comes from a `Scheduled date: 7 Jan 2027` line. AI also reads loosely worded dates ("mid-January, before the webinar") and any product, post type or platforms the idea mentions. It never guesses.
- If the date has passed, the idea says `Not scheduled: ...`, or it gives no date, the date is left empty for you to pick.
- If AI is unavailable, the form says so and is filled from what the idea states.
- Once you create a blog, the idea leaves the active list and work continues on the blog. After a social post, the idea stays on the list.
- Only the person who added an idea, or an admin, can delete it.
- The **Kind** filter narrows the list to new or refresh ideas.

## Ask AI (guidance-only)
Ask AI lives on blog and social post detail pages, and on Dashboard, Tasks and Calendar. It never edits records or runs transitions.

### What you can ask
- **Workflow questions** (what to do next, why you're stuck):
  - `Why can't I publish this?`
  - `What's blocking me right now?`
  - `What do I need before moving to review?`
- **Factual questions** about the record (grounded in DB metadata, never guessed):
  - `What is the title of this blog?`
  - `Who is the writer?` / `Who created this post?` / `Who has this right now?`
  - `When was this published?` / `When was this scheduled?`
  - `How long did it take from draft to publish?`
- **Team questions** (on Dashboard, Tasks and Calendar), answered from every open blog and social post, not only your own:
  - `What’s waiting on me right now?`
  - `What is late across the team?`
  - `What is Ali working on?`
- Dashboard, Tasks and Calendar answers include links to the blogs and posts they name.
- If a fact isn’t on record (or RLS hides it from you), Ask AI says so instead of inventing an answer.
- If the AI model is unavailable, the panel says so and shows a basic rule-based view of the record instead; that view may not answer your exact question.

### In-panel controls
- **Quick prompts** are context-aware (different suggestions for blogs, social posts, and your team's workspace pages).
- **Follow-up questions**: after an answer, type another question in the box at the bottom. Ask AI keeps the conversation in view and understands what "it" or "that" refers to.
- **Start over** (below the latest answer) clears the conversation and returns the panel to quick prompts without closing it.
- **Retry** (on errors) replays your last question.
- The panel clears automatically when you navigate to a different record.

### Stage-specific behavior
- On **blogs**, timeline answers prefer the real publish event; if the displayed date differs (because admin backdated it) both are surfaced.
- All dates render in the timezone you’ve set in [Settings](/settings).

### Under the hood
- Natural-language interpretation uses Gemini first when available; deterministic logic is the fallback.
- Deterministic workflow analysis (blockers, gates, transitions) is always the authority regardless of which source phrased the answer.

## Visual direction
Content Relay uses an authored workspace hierarchy rather than a generic dashboard template:
- The home page leads with one dominant “Today’s relay” work region, followed by quieter supporting context.
- Workflow colors communicate state; gradients and decorative motion are reserved for intentional brand moments.
- Empty, loading, and error states explain what happened and what to do next.
- Main pages keep shortcut key combinations out of the chrome; use the clickable `Shortcut` affordance and shared shortcuts modal when available.
- Useful links expose consistent `Open` / `Copy` actions, and all controls use the shared icon and button primitives.
- Calendar tiles and event cards use flat surfaces with filled/outlined site markers; today and focused dates use restrained borders/rings rather than glows.
- Ask AI next steps, comments, and assignment history use readable divided rows, while only actionable warnings retain callout surfaces.
- Login keeps one quiet brand accent and a static wave so the sign-in form remains the visual anchor.

## 7) Transition gates reference
- Never transition without required target-stage fields.
- Never publish social content without a saved valid live link.
- Never rollback execution-stage social work without a reason.
- Never finalize blog publishing before writing handoff and reviewer checkpoint.

## 7a) Sidebar behavior
- The sidebar remembers your preferred collapsed/expanded state in the browser.
- On narrower screens (below ~1400px) the sidebar auto-collapses the first time you load the app, to keep list views readable. Once you toggle it manually, your choice is remembered across pages and viewport changes.
- Under OS `prefers-reduced-motion`, sidebar animations are disabled and layout updates are applied immediately.

## 7b) First-run walkthrough
- The first time you open the app, a small getting-started panel appears in the lower-right with four quick steps: welcome → capture an idea → write and submit → schedule and publish.
- Close it with `Skip` or complete the walkthrough; it won’t show again on this browser.
- It respects `prefers-reduced-motion`; transitions are disabled when the OS setting is on.

## 7c) Display density
- [Settings](/settings) → `My Profile` exposes a `Display density` toggle: `Compact` (default) or `Comfortable`.
- Choice persists in your browser and applies to every data table in the app.
- There is no “toggle density from within a table” shortcut yet; change it once in Settings and all tables follow.

## 7d) Copy buttons (Google Doc / Live URL / Canva)
- Wherever the app shows a useful link with an `Open` / `Copy` pair, clicking `Copy` now posts a specific toast — for example `Copied Google Doc URL` or `Copied Live URL` — so you always know which value landed on the clipboard.
- The button briefly turns green on success and reverts after ~1s.

## 7e) Ask AI “Based on” panel
- When Ask AI answers with supporting links, the answer includes a collapsible `Based on` panel.
- Expanding it shows the curated list of links Ask AI used plus the response source (`deterministic` vs `gemini` + model).
- This is read-only and exists so you can quickly verify what Ask AI anchored its guidance to.

## 8) Setup and intake basics
- Create work from direct create or conversion from [Ideas](/ideas).
- Assign clear ownership before first transition.
- Confirm first-stage required fields at creation time.
- Use [Settings](/settings) to configure profile/timezone/notifications.
- Your selected timezone in Settings is used across comments, timelines, tables, calendar, and record history displays.
- The only UTC exception is admin Activity History in Settings, which stays in UTC for cross-user operations.
- Keep deployments on latest database migrations so dashboard/task queues remain responsive at higher data volume.
- Protected pages require a valid signed-in session; if your session expires you’ll be redirected to [Login](/login) and can continue after signing in again.

## 8a) If a page won't open or keeps loading
- **Pages stay on grey loading blocks, or clicking a link sends you back to Home:** your network may be blocking the database address the app uses (`*.supabase.co`). Other websites still work, so it is easy to miss. Switch network (phone hotspot or VPN) and reload.
- **Still stuck after switching network:** sign out from the account menu, sign back in, and reload.
- **Only one record fails:** it may have been deleted, or you may not have access. Ask an admin.

## 9) Quick SOP card
1. Open [My Tasks](/tasks)
2. Work `Required by me`
3. Check transition gates
4. Move stage
5. Confirm handoff or wait-state

## 10) Associated Content: Navigating between blogs and social posts
### Quick navigation patterns
- **Dashboard**: Click the "Associated Content" badge on any row:
  - Blog row → Shows count + titles of linked social posts → Click to navigate to `/social-posts?associated_blog={blogId}`
  - Social row → Shows associated blog title → Click to navigate to `/blogs?filter={blogId}`
- **Blog detail drawer**: "Associated Social Posts" section shows all posts linked to that blog
  - Each post title is clickable → Opens full social post detail page
  - View post type, status, platforms, and scheduled date at a glance
- **Social post detail page**: "Associated Blog" context card shows the linked blog
  - Blog title is clickable → Opens full blog detail view
  - Shows blog's writer/publisher status and scheduled dates
  - Quick links to draft doc and live blog URL for reference

### Social posts list filtering
- Use the "Associated Blog" dropdown filter to narrow by linked blog:
  - Default: `All Blogs` (shows all social posts)
  - Select a blog name to show only social posts linked to that blog
  - Selected filter appears in the active filter pills (removable with X)
  - Combine with Status filter for precise triage
- Filter respects deep-linked URL params: `?associated_blog={blogId}`
- Click "Clear all filters" to reset to default view

### Workflow example: Blog → Social posts
1. Open [Dashboard](/dashboard)
2. Find a blog row with linked social posts (badge shows count)
3. Click the "Associated Content" badge → Filtered social posts list
4. Review all social posts for that blog
5. Click a social post title → Opens full social post editor

### Workflow example: Social post → Blog context
1. Open [Social Posts](/social-posts)
2. Click a social post title → Enters full editor view
3. Scroll to "Associated Blog" section (before Comments)
4. Review linked blog status and scheduled dates
5. Click blog title or "Open blog" button → Navigates to blog detail page

## 11) Slack workflow alerts
- Workflow updates are posted to `#content-ops-alerts` when something is waiting on someone, and when it is published. By default there is no alert for newly created items, social creative approval, or awaiting live link.
- On weekdays one message lists overdue work.
- Admins choose the alerts, comment text and quiet hours in Settings → Slack Channel Alerts. "Mute Slack" on a blog or social post silences that item for everyone. The button shows only to admins and the people on that item (writer, publisher, assignee, reviewer or creator), and shows who muted it.
- The bell tells you when something is assigned to you, waiting on you, commented on or published.
- Each alert shows the content type and site, the title, what happened, and who did it, followed by a link button such as `[Open blog]`, `[Open post]` or `[Submit link]`.
- A Dashboard bulk edit posts one alert, `N blogs updated`, with what changed, the first 10 titles, and an `[Open blogs]` link.
- If app URL config is missing, links still work via fallback base URL: `https://sighthound-content-ops.vercel.app`.
- Link previews are intentionally suppressed to keep channel alerts compact.
- New blog/social comments also post to Slack with full comment text (multi-line), plus author and record context.

## 12) Claude connector (MCP)
An admin can connect Claude (or another MCP client) to Content Relay. The connector acts as one configured Relay user, so it can only see and do what that user's role allows, and every change it makes shows that user in history and Slack.

What it can do:
- **Read:** list and open blogs, social posts and ideas; list users; show `My Tasks`; list the changes it made (`list_mcp_changes`).
- **Write (only when an operator turns writes on):** create and update blogs, move social posts through their stages, edit social briefs and assignments, save live links, comment, create and edit ideas (including the planned date and planned writer), and delete ideas or unpublished social posts. Writes follow the same workflow rules as the app; deletes should be confirmed with you first. Blogs cannot be deleted through it.
- Search matches titles and emails even when they contain punctuation, for example `Redactor 4.0: What's new` or a full email address.

Blog article text is not stored in Relay: use the blog's `google_doc_url` for the draft.

Operator details (endpoints, the bearer and URL-secret options, logging trade-offs) are in `OPERATIONS.md` §14.
