"use client";
import Link from "next/link";

import { AppShell } from "@/components/app-shell";
import { DataPageHeader } from "@/components/data-page";
import { ProtectedPage } from "@/components/protected-page";

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="space-y-3 rounded-xl border border-[color:var(--sh-gray-200)] bg-white p-3 sm:p-4 md:p-5"
    >
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      <div className="space-y-3 text-sm text-navy-500">{children}</div>
    </section>
  );
}

function InternalPageLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className="font-medium text-sky-700 underline underline-offset-2">
      {children}
    </Link>
  );
}

export default function ResourcesPage() {
  return (
    <ProtectedPage>
      <AppShell>
        <div className="max-w-5xl space-y-4 sm:space-y-5">
          <DataPageHeader
            title="User Manual"
            description="A friendly walkthrough of how work moves through Content Relay — who acts next, what each stage expects, and where to go when you get stuck."
          />

          <p className="text-sm text-navy-500">
            Want it offline?{" "}
            <a
              href="/relay-user-guide.md"
              download="relay-user-guide.md"
              className="font-medium text-sky-700 underline underline-offset-2"
            >
              Download the detailed user guide (.md)
            </a>
          </p>

          <Section id="quick-nav" title="Quick navigation">
            <p>Not sure where to start? Jump straight to the part you need:</p>
            <ul className="grid gap-2 sm:grid-cols-2 sm:gap-3">
              <li>
                <InternalPageLink href="#what-this-app-does">1) What this app does</InternalPageLink>
              </li>
              <li>
                <InternalPageLink href="#key-concepts">2) Key concepts and ownership</InternalPageLink>
              </li>
              <li>
                <InternalPageLink href="#roles">Roles and what each can do</InternalPageLink>
              </li>
              <li>
                <InternalPageLink href="#social-pipeline">3) Social post pipeline</InternalPageLink>
              </li>
              <li>
                <InternalPageLink href="#blog-pipeline">4) Blog pipeline</InternalPageLink>
              </li>
              <li>
                <InternalPageLink href="#daily-rhythm">5) Daily execution rhythm</InternalPageLink>
              </li>
              <li>
                <InternalPageLink href="#tools">6) Visibility tools</InternalPageLink>
              </li>
              <li>
                <InternalPageLink href="#search">Search</InternalPageLink>
              </li>
              <li>
                <InternalPageLink href="#ideas">Ideas</InternalPageLink>
              </li>
              <li>
                <InternalPageLink href="#ask-ai">Ask AI</InternalPageLink>
              </li>
              <li>
                <InternalPageLink href="#gates">7) Transition gates</InternalPageLink>
              </li>
              <li>
                <InternalPageLink href="#sop-card">8) SOP card</InternalPageLink>
              </li>
              <li>
                <InternalPageLink href="#associated-content">9) Associated Content navigation</InternalPageLink>
              </li>
              <li>
                <InternalPageLink href="#inbox">10) Inbox</InternalPageLink>
              </li>
              <li>
                <InternalPageLink href="#workspace-upgrades">11) Workspace upgrades</InternalPageLink>
              </li>
              <li>
                <InternalPageLink href="#slack-alerts">12) Slack alerts</InternalPageLink>
              </li>
              <li>
                <InternalPageLink href="#trouble-loading">13) If a page won&apos;t open</InternalPageLink>
              </li>
            </ul>
          </Section>

          <Section id="start-by-role" title="Start here by role">
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <span className="font-medium text-ink">Writer:</span> open{" "}
                <InternalPageLink href="/tasks">My Tasks</InternalPageLink>, then see the{" "}
                <InternalPageLink href="#blog-pipeline">blog pipeline</InternalPageLink> for the
                writing stages. Plan dates in{" "}
                <InternalPageLink href="/calendar">Calendar</InternalPageLink>.
              </li>
              <li>
                <span className="font-medium text-ink">Publisher:</span>{" "}
                <InternalPageLink href="/tasks">My Tasks</InternalPageLink> shows blogs ready for
                you; the <InternalPageLink href="#blog-pipeline">blog pipeline</InternalPageLink>{" "}
                covers the publishing stages.
              </li>
              <li>
                <span className="font-medium text-ink">Editor / Reviewer:</span>{" "}
                <InternalPageLink href="/tasks">My Tasks</InternalPageLink> lists drafts and social
                posts waiting for your review; <InternalPageLink href="#roles">Roles</InternalPageLink>{" "}
                explains who may approve.
              </li>
              <li>
                <span className="font-medium text-ink">Admin:</span>{" "}
                <InternalPageLink href="/dashboard">Dashboard</InternalPageLink> for triage and bulk
                edits, <InternalPageLink href="/settings">Settings</InternalPageLink> for users,{" "}
                <InternalPageLink href="/settings/permissions">Permissions</InternalPageLink> for role
                toggles.
              </li>
              <li>
                <span className="font-medium text-ink">Viewer:</span> read{" "}
                <InternalPageLink href="/dashboard">Dashboard</InternalPageLink>,{" "}
                <InternalPageLink href="/blogs">Blogs</InternalPageLink>,{" "}
                <InternalPageLink href="/social-posts">Social Posts</InternalPageLink> and{" "}
                <InternalPageLink href="/calendar">Calendar</InternalPageLink>; keep your own profile
                up to date in <InternalPageLink href="/settings">Settings</InternalPageLink>.
              </li>
            </ul>
          </Section>

          <Section id="what-this-app-does" title="1) What this app does">
            <p>
              Content Relay is your shared home for moving content from rough idea to published
              post. It keeps two tracks tidy — Blogs and Social Posts — so everyone knows what stage
              a piece is in, who owns the next step, and what needs to happen before it can move
              forward.
            </p>
            <div
              className="-mx-3 overflow-x-auto px-3 focus-visible:outline-none focus-visible:shadow-brand-focus sm:mx-0 sm:px-0"
              tabIndex={0}
              role="region"
              aria-label="Scrollable table"
            >
              <table className="min-w-[640px] border-collapse text-left text-sm sm:min-w-full">
                <thead>
                  <tr className="border-b border-[color:var(--sh-gray-200)] text-ink">
                    <th className="whitespace-nowrap py-2 pr-3 font-semibold sm:pr-4">Track</th>
                    <th className="py-2 pr-3 font-semibold sm:pr-4">What it manages</th>
                    <th className="py-2 font-semibold">End state</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-[color:var(--sh-gray)]">
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Blogs</td>
                    <td className="py-2 pr-3 sm:pr-4">Editorial writing and publishing flow</td>
                    <td className="py-2">Published blog</td>
                  </tr>
                  <tr>
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Social Posts</td>
                    <td className="py-2 pr-3 sm:pr-4">Creative, review, publishing, and live-link proof</td>
                    <td className="py-2">Published post with valid live link</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p>
              A typical day looks like this: pick up what’s yours in{" "}
              <InternalPageLink href="/tasks">My Tasks</InternalPageLink>, keep an eye on the bigger
              picture in <InternalPageLink href="/dashboard">Dashboard</InternalPageLink>, and plan
              timing in <InternalPageLink href="/calendar">Calendar</InternalPageLink>.
            </p>
          </Section>

          <Section id="key-concepts" title="2) Key concepts and ownership">
            <p>
              A few short definitions will make the rest of this manual click.
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <span className="font-medium text-ink">Stage:</span> where a piece of content
                currently sits in its workflow.
              </li>
              <li>
                <span className="font-medium text-ink">Gate:</span> the small set of things
                that must be true before the work can move to the next stage.
              </li>
              <li>
                <span className="font-medium text-ink">Handoff:</span> the moment ownership
                passes from one person to the next.
              </li>
              <li>
                <span className="font-medium text-ink">Terminal stage:</span> the work is done
                — nothing else is expected.
              </li>
            </ul>
            <p className="font-medium text-ink">Who acts when</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>If it’s a work stage, the person assigned to do the work acts next.</li>
              <li>If it’s a review stage, the reviewer acts next.</li>
              <li>If it’s a terminal stage, you’re done — enjoy the win.</li>
            </ul>
          </Section>

          <Section id="roles" title="Roles and what each can do">
            <p>
              Your role decides which buttons you see. If an action is missing or greyed out, it usually means the work is not assigned to you at that stage.
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <span className="font-medium text-ink">Writer:</span> creates blogs, ideas and social posts. Writes, then sends their own draft for review.
              </li>
              <li>
                <span className="font-medium text-ink">Publisher:</span> publishes approved blogs: starts publishing, sends it for review, marks it published.
              </li>
              <li>
                <span className="font-medium text-ink">Editor:</span> reviews other people&apos;s work: approves it or sends it back. Can be chosen as the reviewer on a social post.
              </li>
              <li>
                <span className="font-medium text-ink">Admin:</span> everything above, plus users, assignments and settings.
              </li>
              <li>
                <span className="font-medium text-ink">Viewer:</span> read-only. Can open and read everything and use Ask AI, but cannot create, edit, comment or delete. Can still update their own profile, timezone and notification settings.
              </li>
            </ul>
            <p className="font-medium text-ink">Rules that apply to everyone</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>One person can hold several roles, for example Writer and Editor, and gets what each role allows. Viewer is the exception: it is never combined with another role.</li>
              <li>Only the person assigned to a stage moves it forward. The assigned writer moves the writing stage; the assigned publisher moves the publishing stage.</li>
              <li>Nobody reviews their own work. Approving or sending back is done by an editor or an admin who is not the person who did the work. Reassigning a blog and approving it in the same save is refused.</li>
              <li>On social posts, the person assigned at the current stage acts. The reviewer must be an editor or an admin, both when the post is created and when the reviewer is changed later. A Viewer cannot be given work.</li>
              <li>Admins can step in on any stage when work is stuck.</li>
            </ul>
            <p>
              When someone becomes a Viewer, their unfinished blogs and active social posts move to the admin who made the change, who can then reassign them. An account set to inactive can no longer sign in, and its open work moves the same way. Admins set this in Settings → User Directory → Edit → Account status, and can set it back to Active. A new person who signs in for the first time can only read until an admin gives them a role. Need a different role or a reassignment? Ask an admin.
            </p>
          </Section>

          <Section id="social-pipeline" title="3) Social post pipeline">
            <p>
              Social posts move through seven stages. Creators draft and publish, reviewers approve
              the creative, and the final stage only closes once a real live link is saved so we
              always have proof of the post.
            </p>
            <div
              className="-mx-3 overflow-x-auto px-3 focus-visible:outline-none focus-visible:shadow-brand-focus sm:mx-0 sm:px-0"
              tabIndex={0}
              role="region"
              aria-label="Scrollable table"
            >
              <table className="min-w-[760px] border-collapse text-left text-sm sm:min-w-full">
                <thead>
                  <tr className="border-b border-[color:var(--sh-gray-200)] text-ink">
                    <th className="whitespace-nowrap py-2 pr-3 font-semibold sm:pr-4">Status</th>
                    <th className="whitespace-nowrap py-2 pr-3 font-semibold sm:pr-4">Owner</th>
                    <th className="py-2 font-semibold">Required action</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-[color:var(--sh-gray)]">
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Draft</td>
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Assigned to</td>
                    <td className="py-2">Complete essentials and submit for review</td>
                  </tr>
                  <tr className="border-b border-[color:var(--sh-gray)]">
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">In Review</td>
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Reviewer</td>
                    <td className="py-2">Approve or request changes</td>
                  </tr>
                  <tr className="border-b border-[color:var(--sh-gray)]">
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Changes Requested</td>
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Assigned to</td>
                    <td className="py-2">Apply changes and resubmit</td>
                  </tr>
                  <tr className="border-b border-[color:var(--sh-gray)]">
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Creative Approved</td>
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Reviewer</td>
                    <td className="py-2">Confirm handoff to execution</td>
                  </tr>
                  <tr className="border-b border-[color:var(--sh-gray)]">
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Ready to Publish</td>
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Assigned to</td>
                    <td className="py-2">Publish the post</td>
                  </tr>
                  <tr className="border-b border-[color:var(--sh-gray)]">
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Awaiting Live Link</td>
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Assigned to</td>
                    <td className="py-2">Submit at least one public live link</td>
                  </tr>
                  <tr>
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Published</td>
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Terminal</td>
                    <td className="py-2">Done</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="font-medium text-ink">What each transition expects</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Submitting a draft for review needs Product, Type, and a Canva URL.
              </li>
              <li>
                Moving into execution (Creative Approved and beyond) also needs Platforms, Caption,
                and the Scheduled Publish Date filled in.
              </li>
              <li>
                Marking a post as Published requires at least one valid public live link saved on
                the record.
              </li>
              <li>
                If you need to send work back from an execution stage, add a short reason so the
                next owner knows what to change.
              </li>
            </ul>
            <p className="font-medium text-ink">The happy path</p>
            <p>
              Draft → In Review → (Changes Requested ↔ In Review) → Creative Approved → Ready to
              Publish → Awaiting Live Link → Published.
            </p>
            <p>
              Work directly from <InternalPageLink href="/social-posts">Social Posts</InternalPageLink>,
              or let <InternalPageLink href="/tasks">My Tasks</InternalPageLink> surface whatever is
              assigned to you first.
            </p>
          </Section>

          <Section id="blog-pipeline" title="4) Blog pipeline">
            <p>
              Blogs follow a two-phase flow: the writing side shapes the content, and the publishing
              side takes it live. Each phase has its own review step so nothing ships without a second
              set of eyes.
            </p>
            <div
              className="-mx-3 overflow-x-auto px-3 focus-visible:outline-none focus-visible:shadow-brand-focus sm:mx-0 sm:px-0"
              tabIndex={0}
              role="region"
              aria-label="Scrollable table"
            >
              <table className="min-w-[760px] border-collapse text-left text-sm sm:min-w-full">
                <thead>
                  <tr className="border-b border-[color:var(--sh-gray-200)] text-ink">
                    <th className="whitespace-nowrap py-2 pr-3 font-semibold sm:pr-4">Stage</th>
                    <th className="whitespace-nowrap py-2 pr-3 font-semibold sm:pr-4">Owner</th>
                    <th className="py-2 font-semibold">Required action</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-[color:var(--sh-gray)]">
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Writing in Progress</td>
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Writer</td>
                    <td className="py-2">Draft and refine content</td>
                  </tr>
                  <tr className="border-b border-[color:var(--sh-gray)]">
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Awaiting Writing Review</td>
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Reviewer</td>
                    <td className="py-2">Approve or send back for revision</td>
                  </tr>
                  <tr className="border-b border-[color:var(--sh-gray)]">
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Writing Approved</td>
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Handoff</td>
                    <td className="py-2">Transfer execution to publishing flow</td>
                  </tr>
                  <tr className="border-b border-[color:var(--sh-gray)]">
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Publishing in Progress</td>
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Publisher</td>
                    <td className="py-2">Prepare and execute publish steps</td>
                  </tr>
                  <tr className="border-b border-[color:var(--sh-gray)]">
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Awaiting Publishing Review</td>
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Reviewer</td>
                    <td className="py-2">Validate readiness before final completion</td>
                  </tr>
                  <tr className="border-b border-[color:var(--sh-gray)]">
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Approved for Publishing</td>
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Publisher</td>
                    <td className="py-2">Complete final publication action</td>
                  </tr>
                  <tr>
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Published</td>
                    <td className="whitespace-nowrap py-2 pr-3 sm:pr-4">Terminal</td>
                    <td className="py-2">Done</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <ul className="list-disc space-y-1 pl-5">
              <li>Publishing can&apos;t start while writing is still open. Complete writing first; the app then starts publishing for the assigned publisher.</li>
              <li>Completing writing needs the Google Doc link, and completing publishing needs the live URL. Every screen checks this and says what is missing. Drafts created or moved through the Claude connector may skip the Google Doc.</li>
              <li>A reviewer (an editor or admin who isn&apos;t the publisher) can approve Awaiting Publishing Review or use <span className="font-medium">Send Back for Changes</span> to return it to Publishing in Progress.</li>
              <li>If someone else changed the blog or post since you opened it, your save is refused instead of overwriting their change. Reload and re-apply your edit; on a social post your typed text stays on screen until you reload.</li>
              <li>Once a publisher has started, the Blogs list, the blog page and the Dashboard all show <span className="font-medium">Publishing</span> until it is published.</li>
            </ul>
            <p className="font-medium text-ink">CardBoard</p>
            <p>
              <InternalPageLink href="/blogs/cardboard">CardBoard</InternalPageLink> shows every blog
              as a card in five columns: Idea, Writing, Reviewing, Publishing, Published. Drag a card
              to move it; the same rules apply as on the blog page.
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Dropping a card from Writing on Reviewing submits the draft for review. A later card dropped on Reviewing is sent back for revision.</li>
              <li>Dropping a card back in its own column does nothing.</li>
              <li>Moving a card to Publishing completes writing and starts publishing for the assigned publisher.</li>
            </ul>
            <p>
              Open <InternalPageLink href="/blogs">Blogs</InternalPageLink> to work the full record,
              or lean on <InternalPageLink href="/tasks">My Tasks</InternalPageLink> when you just
              want to clear your plate.
            </p>
          </Section>

          <Section id="daily-rhythm" title="5) Daily execution rhythm">
            <p>
              A rhythm that works for most people:
            </p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>
                Start your day in <InternalPageLink href="/tasks">My Tasks</InternalPageLink>.
              </li>
              <li>Knock out everything in <span className="font-medium">Required by me</span> first.</li>
              <li>
                Before moving a piece forward, glance at the checklist to confirm the required
                fields are in.
              </li>
              <li>Move the status forward once the gate is green.</li>
              <li>
                Keep an eye on <span className="font-medium">Waiting on Others</span> so nothing
                quietly stalls.
              </li>
            </ol>
            <p>
              Keeping statuses honest, adding a quick reason when you send work back, and attaching
              proof before you publish is what keeps the whole pipeline trustworthy.
            </p>
          </Section>

          <Section id="tools" title="6) Visibility tools">
            <p>A quick tour of where to look for what:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <InternalPageLink href="/tasks">My Tasks</InternalPageLink> — the shortest answer to
                “what should I do right now?” The <span className="font-medium">By publish date</span>{" "}
                buttons above the table split your tasks into Overdue, This week, Next week, Later and
                No date, each with a count. Click a group to hide or show it. Later starts hidden;{" "}
                <span className="font-medium">Show all</span> brings everything back.
              </li>
              <li>
                <InternalPageLink href="/inbox">Inbox</InternalPageLink> — a single place to scan
                what’s required of you, what’s waiting on others, and recent activity across blogs
                and social posts.
              </li>
              <li>
                <InternalPageLink href="/dashboard">Dashboard</InternalPageLink> — the cross-content
                health view for triage and prioritization.
              </li>
              <li>
                Dashboard overview and snapshot insights refresh in the background, so the numbers
                stay fresh while you keep working.
              </li>
              <li>
                For dashboard filtering, start with <span className="font-medium">Lens</span>, tune
                with the default filters (<span className="font-medium">Content Type</span>,{" "}
                <span className="font-medium">Status</span>,{" "}
                <span className="font-medium">Assigned to</span>,{" "}
                <span className="font-medium">Site</span>), and open{" "}
                <span className="font-medium">More filters</span> only when you need advanced
                blog/social controls.
              </li>
              <li>
                Filter options show live counts, and{" "}
                <span className="font-medium">Lens shortcuts</span> let you save the views you use
                most for one-click reuse.
              </li>
              <li>
                <InternalPageLink href="/calendar">Calendar</InternalPageLink> — the place to plan
                timing and spot scheduling conflicts. Toggle between{" "}
                <span className="font-medium">Month</span>,{" "}
                <span className="font-medium">Week</span>, and{" "}
                <span className="font-medium">Stream</span> views. Stream is a compact
                spreadsheet-style view that scrolls weeks infinitely, with one row per site
                (SH, RED) per week and blog titles placed in their scheduled day column.
                Click a title to open the detail drawer; press <span className="font-medium">S</span>
                {" "}to switch into Stream mode. Ideas with a planned date show on their day with a
                dashed outline and an <span className="font-medium">Idea</span> label; the{" "}
                <span className="font-medium">Planned Ideas</span> button hides or shows them.
              </li>
              <li>
                <span className="font-medium text-ink">Rescheduling on the Calendar:</span> drag a
                blog to another day or use Reschedule in its side panel. You confirm first (with a
                warning if the date is in the past), and the{" "}
                <em>Moved to &lt;date&gt;</em> message has an <span className="font-medium">Undo</span>{" "}
                button (the message stays 5 seconds; hover over it to keep it open). If someone changed
                the blog since your calendar loaded, the move is refused so their change isn&apos;t
                overwritten; click Refresh in that message and try again. Published blogs keep
                their date, and social posts are rescheduled on the post itself.
              </li>
              <li>
                <span className="font-medium text-ink">Dashboard bulk edit:</span> select blogs,
                choose a new writer, publisher or status, and confirm. Each blog gets the same checks
                as a single edit; any that can&apos;t take the change are listed, and Slack gets one
                summary message for the whole edit.
              </li>
              <li>
                <InternalPageLink href="/settings">Settings</InternalPageLink> — your profile,
                timezone, notifications, and connected services.
              </li>
            </ul>
          </Section>

          <Section id="search" title="Search">
            <p>
              Search is the <span className="font-medium">Search</span> button in the top bar. It
              finds blogs, social posts and ideas by title, plus pages and commands.
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Type at least two characters. Every word you type must be in the title, in any order. Extra spaces, commas and quote style (straight or curly) don&apos;t matter.</li>
              <li>Results are ranked: titles that start with your words first, then titles where a word starts with them, then the rest. Blogs, social posts and ideas each keep a few slots, so a long list of blogs doesn&apos;t hide a matching post. At most 15 results show.</li>
              <li>Pick a result to open it. An idea that has become a blog opens that blog; an idea that is still open opens the Ideas page scrolled to it.</li>
              <li>It does not search comments, owners or statuses. Use the Dashboard filters for those.</li>
              <li>The <span className="font-medium">Shortcut</span> link at the bottom of the search box lists the keyboard shortcuts.</li>
            </ul>
          </Section>

          <Section id="ideas" title="Ideas">
            <p>
              <InternalPageLink href="/ideas">Ideas</InternalPageLink> is where content starts:
              capture a topic, then turn it into a scheduled blog or a social post.
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li><span className="font-medium text-ink">Quick capture</span> at the top saves a title in one step. <span className="font-medium text-ink">New Idea</span> adds the site, a description and the kind: <em>New</em> content, or a <em>Refresh</em> of an already published blog.</li>
              <li>Each idea shows its comments and references. <span className="font-medium text-ink">Edit Idea</span> changes it.</li>
              <li><span className="font-medium text-ink">Plan an idea (optional):</span> in New Idea or Edit Idea, set a planned date (the day it should publish) and a planned writer. The idea&apos;s creator and admins can set them. Planned ideas show on the Calendar for everyone. Planning sends no alerts; it becomes the writer&apos;s task when the idea is converted.</li>
              <li>An idea whose planned date has gone by shows a red <span className="font-medium text-ink">Past date</span> mark. Move the date, convert the idea, or leave it.</li>
              <li><span className="font-medium text-ink">Smart Convert</span> opens a menu: pick <em>Blog</em> or <em>Social Post</em>. The new form is filled in with what the idea says: title, site (blogs), product (social posts), scheduled date, and the description as the first comment. You fill in the rest; nothing is saved until you create.</li>
              <li>On a blog, the date comes from the idea&apos;s planned date and the writer from its planned writer (when you may assign writers). Without a planned date, the date comes from a <em>Scheduled date: 7 Jan 2027</em> line. AI also reads loosely worded dates (&ldquo;mid-January, before the webinar&rdquo;) and any product, post type or platforms the idea mentions. It never guesses.</li>
              <li>If the date has passed, the idea says <em>Not scheduled</em>, or it gives no date, the date is left empty for you to pick.</li>
              <li>If AI is unavailable, the form says so and is filled from what the idea states.</li>
              <li>Once you create a blog, the idea leaves the active list and work continues on the blog. After a social post, the idea stays on the list.</li>
              <li>Only the person who added an idea, or an admin, can delete it.</li>
              <li>The <span className="font-medium text-ink">Kind</span> filter narrows the list to new or refresh ideas.</li>
            </ul>
          </Section>

          <Section id="ask-ai" title="Ask AI">
            <p>
              Ask AI is the <span className="font-medium">Ask AI</span> button in the top bar on
              blog and social post pages, and on Dashboard, Tasks and Calendar. It explains stages,
              blockers, ownership and next steps from live data. It never writes content, edits a
              record or moves anything between stages.
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li><span className="font-medium text-ink">On a blog or post:</span> ask what is blocking it, what is still needed to move on, who has it right now, or when it is scheduled and whether that is late.</li>
              <li><span className="font-medium text-ink">On Dashboard, Tasks and Calendar:</span> ask about the whole team&apos;s open work, for example what is waiting on you, what is late, or what a person is working on. Answers link to the blogs and posts they name.</li>
              <li><span className="font-medium text-ink">Follow-ups:</span> type another question under the answer; Ask AI keeps the conversation in view. <em>Start over</em> clears it.</li>
              <li>If something isn&apos;t on record, or you can&apos;t see it, Ask AI says so instead of guessing.</li>
              <li>If the AI model is unavailable (for example billing credits ran out), the panel says so and shows a basic rule-based view that may not answer your exact question.</li>
              <li>Expand <em>Based on</em> under an answer to see the links it used.</li>
            </ul>
          </Section>

          <Section id="gates" title="7) Transition gates (quick reference)">
            <p>A handful of rules keep the pipeline honest. Think of these as friendly guardrails:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Fill in the required fields before moving a stage forward.</li>
              <li>A social post can only be marked Published once a valid live link is saved.</li>
              <li>When you send a social post back, add a short reason so the next owner knows what to fix.</li>
              <li>Blog publishing can only finish after the writing handoff and review checkpoint are done.</li>
            </ul>
          </Section>

          <Section id="sop-card" title="8) SOP card">
            <p className="font-medium text-ink">Your one-screen daily routine</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>
                Open <InternalPageLink href="/tasks">My Tasks</InternalPageLink>.
              </li>
              <li>Work through <span className="font-medium">Required by me</span>.</li>
              <li>Double-check the transition gate before moving on.</li>
              <li>Advance the stage.</li>
              <li>Confirm the handoff or note what you’re waiting on.</li>
            </ol>
          </Section>

          <Section id="associated-content" title="9) Associated Content navigation">
            <p className="font-medium text-ink">Jumping between linked blogs and social posts</p>
            <p>
              A lot of social posts are promoting a specific blog. These shortcuts make moving
              between the two feel natural.
            </p>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <span className="font-medium text-ink">Dashboard:</span> Click the &quot;Associated Content&quot; badge
                on any row to navigate between blogs and their linked social posts. Blog rows show a count badge;
                social rows show the associated blog title.
              </li>
              <li>
                <span className="font-medium text-ink">Blog detail drawer:</span> Open the &quot;Associated Social Posts&quot;
                section to see all social posts linked to that blog. Click any post title to open its full editor.
              </li>
              <li>
                <span className="font-medium text-ink">Social post editor:</span> View the &quot;Associated Blog&quot;
                context card (before Comments) to see the linked blog&apos;s workflow status, scheduled dates, and quick
                links to draft doc and live blog.
              </li>
              <li>
                <span className="font-medium text-ink">Social posts list filter:</span> Use the &quot;Associated Blog&quot;
                dropdown to filter social posts by linked blog. Combine with Status filter for precise triage.
              </li>
              <li>
                <span className="font-medium text-ink">Deep linking:</span> URL params are preserved:
                `?associated_blog=&#123;blogId&#125;` for filtered social posts, `?filter=&#123;blogId&#125;` for filtered blogs.
              </li>
            </ul>
          </Section>

          <Section id="inbox" title="10) Inbox">
            <p>
              <InternalPageLink href="/inbox">Inbox</InternalPageLink> is a focused view for quick
              triage across both tracks. It reads the same server queue as My Tasks and the
              dashboard snapshot, so counts stay aligned — nothing new is invented here.
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <span className="font-medium text-ink">Required</span> — work where you’re the
                current owner and an action is expected from you.
              </li>
              <li>
                <span className="font-medium text-ink">Waiting</span> — items where someone
                else owns the next action; use this tab when you’re chasing a handoff.
              </li>
              <li>
                <span className="font-medium text-ink">Activity</span> — the most recent
                status and assignment changes across blogs and social posts.
              </li>
            </ul>
            <p>
              Each row deep-links straight to the underlying blog or social post detail page.
              Archive and snooze aren’t available yet — items clear from a tab when their state
              changes.
            </p>
          </Section>

          <Section id="workspace-upgrades" title="11) Workspace upgrades">
            <p className="font-medium text-ink">First-run walkthrough</p>
            <p>
              New users see a small getting-started panel in the lower-right corner the first time
              they open the app. It covers capturing an idea, writing and submitting, and
              scheduling to publish. Skip or complete it — it won’t come back in this browser.
            </p>

            <p className="font-medium text-ink">Display density</p>
            <p>
              Pick Compact (default) or Comfortable in{" "}
              <InternalPageLink href="/settings">Settings</InternalPageLink> → My Profile. All
              tables across the app honour your choice and remember it in this browser.
            </p>

            <p className="font-medium text-ink">Smart copy feedback</p>
            <p>
              The Copy button next to Google Doc, Live URL, and similar links now shows a specific
              confirmation toast like <em>Copied Google Doc URL</em>, so you always know what
              landed on the clipboard.
            </p>

            <p className="font-medium text-ink">Ask AI &ldquo;Based on&rdquo; panel</p>
            <p>
              When Ask AI returns an answer with supporting links, expand the <em>Based on</em>
              section to see the curated links it referenced and the response source
              (deterministic vs Gemini). The panel is read-only and helps you verify the answer
              came from your record rather than a guess.
            </p>

            <p className="font-medium text-ink">Next Action column on My Tasks</p>
            <p>
              <InternalPageLink href="/tasks">My Tasks</InternalPageLink> shows a verb-first Next
              Action column. When it’s your turn you see a direct action like <em>Submit Draft</em>{" "}
              or <em>Publish Blog</em>; when someone else owns the step you see 
              <em>Waiting on &lt;name&gt;</em>.
            </p>

            <p className="font-medium text-ink">Shareable record links</p>
            <p>
              Adding <code>?record=blog:&lt;id&gt;</code> or <code>?record=social:&lt;id&gt;</code>
              to a list URL opens the matching detail page. Useful for sharing a specific record
              without pre-filtering the list.
            </p>

            <p className="font-medium text-ink">Responsive sidebar</p>
            <p>
              Below roughly 1400px the sidebar starts collapsed so list views breathe. Your manual
              toggle is remembered afterwards and wins over the auto behaviour.
            </p>
          </Section>

          <Section id="slack-alerts" title="12) Slack alerts">
            <ul className="list-disc space-y-1 pl-5">
              <li>Alerts post to <span className="font-medium">#content-ops-alerts</span> when something is waiting on someone, when it is published, and for new comments.</li>
              <li>On weekdays one message lists overdue work.</li>
              <li>Admins choose the alerts and quiet hours in Settings. <em>Mute Slack</em> on a blog or social post silences that item for everyone; only admins and the people on that item see it.</li>
              <li>The bell tells you when something is assigned to you or waiting on you.</li>
              <li>Each alert shows the type, site and title, what happened and who did it, with a link button such as <em>[Open blog]</em>, <em>[Open post]</em> or <em>[Submit link]</em>.</li>
              <li>A Dashboard bulk edit posts a single alert, <em>N blogs updated</em>, with what changed and the first 10 titles.</li>
            </ul>
          </Section>

          <Section id="trouble-loading" title="13) If a page won't open or keeps loading">
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <span className="font-medium text-ink">Grey loading blocks that never fill in, or links that send you back to Home:</span>{" "}
                your network may be blocking the database address the app uses. Other websites
                still work, so it is easy to miss. Switch network (phone hotspot or VPN) and reload.
              </li>
              <li>
                <span className="font-medium text-ink">Still stuck after switching:</span> sign out
                from the account menu, sign back in, and reload.
              </li>
              <li>
                <span className="font-medium text-ink">Only one record fails:</span> it may have been
                deleted, or you may not have access. Ask an admin.
              </li>
            </ul>
          </Section>
        </div>
      </AppShell>
    </ProtectedPage>
  );
}
