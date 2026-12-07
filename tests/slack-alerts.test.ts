import { isSlackAlertEnabled, quietHoursPostAt } from "@/lib/slack-events";

import { buildMessage } from "../supabase/functions/slack-notify/message.mjs";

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
