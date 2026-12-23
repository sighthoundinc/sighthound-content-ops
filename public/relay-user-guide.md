# Content Relay — User Guide

*For everyone on the marketing team. Written from the live app as of 9 Dec 2026 (build cf99be0). Keep this file up to date when the app changes; see "Maintaining this guide" at the end.*

Content Relay is where our blogs and social posts move from an idea to a published piece. Every item always has **one current owner**, and the app tells you what that person has to do next.

---

## 1. Your first day

1. Sign in with **Google** or **Slack** at https://sighthound-content-ops.vercel.app.
2. A new account starts as **Viewer**: you can read everything but not edit. You'll see a note saying so. Ask Haris (admin) to give you your role (Writer, Publisher, Editor).
3. Open **Settings → My Profile** and check your **timezone** (all dates in the app use it), week start, and table density (Compact / Comfortable).
4. In **Settings → In-app notifications** choose what rings your bell. Tip: turn off "your own stage changes" if you don't want to be notified about your own actions.

## 2. Find your way around

| Where | What it's for |
|---|---|
| **Home** (logo) | "Today's relay": what needs you now and a snapshot of your tasks |
| **My Tasks** | Your daily list. *Required by you* = you act. *Waiting on others* = you wait |
| **Inbox** (`/inbox`, or bell → *Open inbox*) | Same queue in three tabs: Required, Waiting, Activity. Not in the sidebar yet |
| **Dashboard** | The whole team's work: overview tiles, filters, table, bulk edit (admins) |
| **Ideas** | Capture topics and turn them into blogs or social posts |
| **Blogs** | Library of every blog. Table View or Pipeline View (CardBoard) |
| **Social Posts** | Every social post. List, Board or Calendar |
| **Calendar** | Scheduled work by day. Month, Week or Stream |
| **CardBoard** | Blog board: Idea → Writing → Reviewing → Publishing → Published |
| **Settings** | Your profile and notifications (admins: users, Slack alerts, permissions) |
| **User Manual** | Profile menu (your name, top right) → User Manual |

**Search:** click **Search** in the top bar (or ⌘K / Ctrl+K). Type two or more letters of a title; quotes and punctuation don't matter. Use ↑/↓ and Enter to open.

**Keyboard shortcuts** (profile menu → Shortcuts): `D` Dashboard, `G` Calendar, `N` New Blog, `Q` quick create, `/` focus search.
> ⚠️ These are single keys. If nothing has the text cursor, typing a word can jump you to another page. Always click into a box before typing.

**Ask AI** (purple button on Dashboard, My Tasks, Calendar, and blog / social post pages) answers questions like "What should I do next?", "Why can't I publish this?" or "What is late across the team?". It never changes anything. If it says *"The AI model isn't available right now"*, you're getting a simpler rule-based answer — tell Haris. After an answer, click back into the box before typing a follow-up.

## 3. Blogs

### Stages
| Stage | Who acts |
|---|---|
| Writing in Progress | Assigned writer |
| Awaiting Writing Review | An editor or admin (not the writer) |
| Needs Revision | Writer |
| Writing Approved | Hand-off to the publisher |
| Publishing in Progress | Assigned publisher |
| Awaiting Publishing Review | Editor or admin (not the publisher) |
| Approved for Publishing | Publisher |
| Published | Done |

### Create a blog
**Blogs → New Blog** (or Dashboard → Add Content → New Blog, or press `N`).
- Fill **Title** (keep it under 120 characters), **Site** (sighthound.com / redactor.com), **Scheduled Publish Date**, **Writer**, **Publisher**. Display date follows the scheduled date unless you untick "Same as Scheduled".
- Google Doc URL and a first comment are optional here.
- Date fields follow your computer's date format (dd/mm/yyyy on most of ours).

### Work on a blog
Open it from My Tasks, Blogs or search. The page has:
- **Next Action** box at the top: what to do, and **Required to move forward** with a *Go to field* button.
- **Jump to**: Details · Workflow · Comments · Assignment & Changes.
- **Writing Workflow**: stage, Google Doc URL (*Open* / *Copy*), *Save Writing Updates*, *Mark Writing Complete*.
- **Publishing Workflow**: stage, Live URL, *Save Publishing Updates*, *Mark Publishing Complete*.
- **Comments** and **Assignment & Changes** (full history by day).

Rules the app checks:
- Writing can't be completed without a **Google Doc URL**; publishing can't be completed without the **live URL**.
- Paste a full link starting with `https://`. If you see *Invalid URL*, fix the link and save again.
- If someone else changed the blog after you opened it, your save is refused with *"This blog changed since you loaded it"*. Reload, then redo your change.

### Mute Slack
Every blog and post has **Mute Slack** next to its title. It silences that item's Slack messages for everyone. Use it for test items.

## 4. Social posts

### Stages
`Draft → In Review → (Changes Requested ↔ In Review) → Creative Approved → Ready to Publish → Awaiting Live Link → Published`

### Create a post
**Social Posts → New Social Post**. Required: **Product**, **Type**, **Assigned to**, **Reviewer** (an editor or admin; usually someone other than the person assigned, though an admin may review their own work). Title, platforms and associated blog are optional (an empty title becomes "Untitled social post"). Quick presets fill common combinations.

### Move it along
The **Next Action** button (top right of the post) always shows the next step; a **Confirm transition** box shows the new status and the next owner before anything changes.
- **Draft → In Review** needs Product, Type and a **Canva link**.
- **Approve Creative** also needs **Platforms, Caption, Scheduled Publish Date**.
- In **Ready to Publish** and **Awaiting Live Link** the brief (caption, date, blog) is locked. An admin can use *Edit Brief* to reopen it.
- **Published** needs a real post link: paste the URL of the actual LinkedIn / Facebook / Instagram post under **Links → Add Link → Save Links**, then **Submit Link**. A platform home page (e.g. `https://www.linkedin.com/`) is not accepted at publish time.
- Sending a post back to *Changes Requested* from execution needs a reason.

## 5. Ideas
- **Quick capture**: type a title, press Enter.
- **New Idea**: add site, description and kind (New content or Refresh of a published blog).
- **Plan an idea (optional)**: in New Idea or Edit Idea, set a planned date and planned writer. Planned ideas show on the Calendar with a dashed outline; a passed date shows a red *Past date* mark. On *Smart Convert* → Blog, the planned date and writer fill the form.
- Each idea has **Edit Idea**, **Smart Convert** (a menu: Blog or Social Post), and Delete (only the person who added it, or an admin).
- *Smart Convert* fills the new form with what the idea says: title, date, description and, for a social post, the product. If the date has passed or there is none, it is left empty. With Blog, the idea only leaves the list once you click **Create Blog**; *Cancel* keeps it.

## 6. Calendar
- **Month / Week / Stream** toggle; ‹ Today › to move; filters for Blogs / Social Posts and *Assigned to*; legend chips hide SH/RED blogs or socials. Stream is the easiest to read on a laptop.
- Click an item to open its side panel. To move a blog: pick a date → **Reschedule** → **Confirm**. You'll be warned if the date is in the past.
- After a move, a message *"Moved to <date>"* with **Undo** shows for about 5 seconds; keep the mouse over it to keep it open.
- Published blogs and social posts can't be moved from the Calendar; change them on their own page. *(from the manual, not re-verified)*
- **Export to Calendar** downloads an .ics file for Outlook / Apple / Google Calendar. *(from the manual, not re-verified)*

## 7. CardBoard
Drag a blog card between columns; the same rules as the blog page apply (dropping a Writing card on Reviewing submits it; dropping a later card on Reviewing sends it back; moving to Publishing completes writing). If a move isn't yours to make, the board says so and nothing changes. Click a card to open the blog.

## 8. Notifications
- **Bell** (top bar): things assigned to you, waiting on you, comments, publications. *Open inbox* shows the full list.
- **Slack `#content-ops-alerts`**: team-wide alerts (waiting on someone, published, comments, daily overdue list on weekdays). Admins choose which alerts post and quiet hours.

## 9. If something goes wrong
| You see | Do this |
|---|---|
| Grey loading blocks forever, or links bounce you to Home | Your network may block `*.supabase.co`. Switch to phone hotspot/VPN and reload |
| "Couldn't load this view … Try again" on one item | The item may be deleted or the link mistyped; ask an admin |
| A button is greyed out | It's not your stage, or a required field is missing — check *Required to move forward* |
| "This … changed since you opened it" | Someone else saved first. Reload and redo your change |
| You suddenly landed on another page while typing | A single-key shortcut fired; go Back — nothing was saved |
| Ask AI says the model isn't available | Answers are simpler; tell Haris |

## 10. Known quirks (Dec 2026)
- Dashboard tiles "Awaiting Live Link" and "Published Last 7 Days" may open a different number of rows than the tile shows; use Social Posts → Status filter for the exact list.
- Blogs list shows only **Published** blogs until you set *Publish state → Include Unpublished*.
- The bell may show only one group of updates; use *Open inbox* to see everything.

---

## Maintaining this guide
- Source of truth for rules: `AGENTS.md` and `HOW_TO_USE_APP.md` in the repo; in-app copy at `/resources`.
- When a PR changes a screen, a button label, a stage rule or a notification, update the matching section here (and `HOW_TO_USE_APP.md`, which feeds `/resources`).
- Re-check section 10 after each fix ships and delete quirks that are gone.
- Walkthrough report this guide was built from: `relay-walkthrough-2026-12-09.md` (same folder).
