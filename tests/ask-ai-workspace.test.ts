import {
  buildDeterministicWorkspaceAnswer,
  summariseWorkspace,
  type WorkspaceBlogRow,
  type WorkspaceSocialRow,
} from "@/app/api/ai/utils/multi-entity-context";
import { validateGeminiOutput } from "@/app/api/ai/utils/output-validator";

const ME = "u-me";
const names = new Map([
  [ME, "Haris"],
  ["u-ali", "Ali Khan"],
  ["u-sara", "Sara Malik"],
]);
const now = new Date("2026-12-02T12:00:00Z");

const blog = (over: Partial<WorkspaceBlogRow>): WorkspaceBlogRow => ({
  id: "b",
  title: "Blog",
  site: "redactor.com",
  writer_status: "in_progress",
  publisher_status: "not_started",
  writer_id: "u-ali",
  publisher_id: ME,
  scheduled_publish_date: null,
  updated_at: "2026-11-22T12:00:00Z",
  ...over,
});
const post = (over: Partial<WorkspaceSocialRow>): WorkspaceSocialRow => ({
  id: "s",
  title: "Post",
  status: "in_review",
  scheduled_date: null,
  updated_at: "2026-12-01T12:00:00Z",
  created_by: "u-ali",
  worker_user_id: "u-ali",
  reviewer_user_id: "u-sara",
  ...over,
});

function run(blogs: WorkspaceBlogRow[], social: WorkspaceSocialRow[]) {
  return summariseWorkspace({ userId: ME, blogs, social, names, today: "2026-12-02", now });
}

describe("Ask AI workspace snapshot", () => {
  it("covers the whole team and names who each item is waiting on", () => {
    const snapshot = run(
      [blog({ id: "b1", title: "Writer's turn" })],
      [post({ id: "s1", title: "Reviewer's turn" })]
    );
    const byTitle = Object.fromEntries(snapshot.items.map((i) => [i.title, i]));

    expect(byTitle["Writer's turn"]).toMatchObject({
      stage: "Writing: In Progress",
      waitingOn: "Ali Khan",
      mine: true, // publisher is the caller
      awaitingMe: false,
      daysSinceUpdate: 10,
    });
    expect(byTitle["Reviewer's turn"]).toMatchObject({
      stage: "In Review",
      waitingOn: "Sara Malik",
      mine: false,
      awaitingMe: false,
    });
    expect(snapshot).toMatchObject({ blogsCount: 1, socialCount: 1, mineCount: 1, awaitingMeCount: 0 });
  });

  it("marks the caller's own move and sorts it first", () => {
    const snapshot = run(
      [
        blog({ id: "b1", title: "Not mine", publisher_id: "u-sara" }),
        blog({ id: "b2", title: "My publish", writer_status: "completed", publisher_status: "in_progress" }),
      ],
      []
    );
    expect(snapshot.items[0]).toMatchObject({
      title: "My publish",
      stage: "Publishing: In Progress",
      waitingOn: "Haris",
      awaitingMe: true,
    });
    expect(snapshot.awaitingMeCount).toBe(1);
  });

  it("treats an item scheduled today as not overdue, and yesterday as overdue", () => {
    const snapshot = run(
      [],
      [
        post({ id: "s1", title: "Today", scheduled_date: "2026-12-02" }),
        post({ id: "s2", title: "Yesterday", scheduled_date: "2026-12-01" }),
      ]
    );
    expect(snapshot.items.find((i) => i.title === "Today")?.overdue).toBe(false);
    expect(snapshot.items.find((i) => i.title === "Yesterday")?.overdue).toBe(true);
    expect(snapshot.overdueCount).toBe(1);
  });

  it("never hands the model raw status keys or user ids", () => {
    const snapshot = run(
      [blog({ writer_status: "needs_revision" }), blog({ writer_status: "completed", publisher_status: "publisher_approved" })],
      ["changes_requested", "creative_approved", "ready_to_publish", "awaiting_live_link"].map((status) =>
        post({ status })
      )
    );
    const text = JSON.stringify(snapshot.items.map((item) => ({ ...item, id: undefined })));
    // The validator is what would throw the model's answer away if it echoed one.
    expect(validateGeminiOutput({ answer: text }).issues.map((i) => i.code)).not.toContain(
      "banned_enum"
    );
    expect(text).not.toMatch(/u-(ali|sara|me)/);
  });

  it("caps the list but keeps team totals", () => {
    const snapshot = run([], Array.from({ length: 45 }, (_, i) => post({ id: `s${i}` })));
    expect(snapshot.items).toHaveLength(40);
    expect(snapshot.truncated).toBe(true);
    expect(snapshot.socialCount).toBe(45);
  });

  it("gives an honest one-line fallback for someone with no items", () => {
    expect(
      buildDeterministicWorkspaceAnswer({ blogsCount: 12, socialCount: 5, overdueCount: 3, mineCount: 0, awaitingMeCount: 0 })
    ).toBe("The team has 12 blogs and 5 social posts open. None of them are assigned to you. 3 are past the scheduled date.");
  });
});
