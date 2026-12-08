import { isSlackAlertEnabled, quietHoursPostAt } from "@/lib/slack-events";

import { buildCard, buildMessage } from "../supabase/functions/slack-notify/message.mjs";

describe("slack alerts", () => {
  it("is quiet about post-publish and intermediate steps unless an admin turns them on", () => {
    expect(isSlackAlertEnabled({}, "social_awaiting_live_link")).toBe(false);
    expect(isSlackAlertEnabled({}, "social_submitted_for_review")).toBe(true);
    expect(
      isSlackAlertEnabled(
        { events: { social_awaiting_live_link: true } },
        "social_awaiting_live_link"
      )
    ).toBe(true);
  });

  it("holds messages until quiet hours end, including overnight windows", () => {
    const now = new Date("2026-12-07T23:30:00Z");
    expect(quietHoursPostAt({ quietStart: 22, quietEnd: 8 }, "UTC", now)).toBe(
      Date.parse("2026-12-08T08:00:00Z") / 1000
    );
    expect(quietHoursPostAt({ quietStart: 1, quietEnd: 8 }, "UTC", now)).toBeUndefined();
  });

  it("ignores a caller-supplied app URL and escapes every name", () => {
    const text = buildMessage({
      eventType: "social_changes_requested",
      socialPostId: "p1",
      title: "T",
      site: "SH",
      appUrl: "https://evil.example",
      actorName: "<!channel>",
      targetUserNames: ["<https://evil.example|here>"],
      note: "<!here> fix the logo",
    });
    expect(text).not.toContain("<!");
    expect(text).not.toContain("<https://evil.example");
    expect(text).toContain("<https://sighthound-content-ops.vercel.app/social-posts/p1|");
    expect(text).toContain("fix the logo");
  });
});

describe("slack thread card", () => {
  const payload = {
    eventType: "social_changes_requested",
    socialPostId: "p1",
    title: "RTX <50> reel",
    site: "SH",
    actorName: "Haris",
    targetUserName: "Ali",
    card: {
      status: "Changes Requested",
      people: [["Assigned to", "Ali"], ["Reviewer", "<!channel>"]],
      date: "2026-12-14",
      product: "Redactor",
      platforms: ["linkedin"],
    },
  };

  it("names the item, its people and date, with names escaped", () => {
    const card = buildCard(payload);
    expect(card).toContain("*RTX &lt;50&gt; reel*");
    expect(card).toContain("Social post  ·  Redactor  ·  linkedin");
    expect(card).toContain("Assigned to: Ali");
    expect(card).toContain("Publish date: Mon, Dec 14, 2026");
    expect(card).not.toContain("<!");
  });

  it("drops the repeated header from replies inside the thread", () => {
    expect(buildMessage(payload, { inThread: true }).split("\n")[0]).toMatch(/^Changes requested/);
  });
});
