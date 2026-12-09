import { getNotificationFromEvent } from "@/lib/emit-event";
import { refreshSlackCard, retireSlackItem } from "@/lib/server-slack-emitter";

function fakeClient(item: { thread_ts?: string; muted?: boolean } | null) {
  const invoke = jest.fn().mockResolvedValue({ data: {}, error: null });
  const deleted: string[] = [];
  const client = {
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: table === "slack_items" ? item : { status: "draft", product: "redactor" },
          }),
        }),
        in: async () => ({ data: [] }),
      }),
      delete: () => ({
        eq: async (_column: string, value: string) => {
          deleted.push(`${table}:${value}`);
          return {};
        },
      }),
    }),
    functions: { invoke },
  };
  return { client: client as never, invoke, deleted };
}

const target = { kind: "social" as const, id: "p1", title: "T", site: "redactor" };

describe("slack card refresh", () => {
  it("only ever updates, and only when the item has a thread", async () => {
    const none = fakeClient(null);
    await refreshSlackCard(none.client, target);
    expect(none.invoke).not.toHaveBeenCalled();

    const threaded = fakeClient({ thread_ts: "C1|1.1" });
    await refreshSlackCard(threaded.client, target);
    expect(threaded.invoke.mock.calls[0][1].body).toMatchObject({
      updateOnly: true,
      threadTs: "C1|1.1",
    });
  });

  it("leaves muted items alone", async () => {
    const muted = fakeClient({ thread_ts: "C1|1.1", muted: true });
    await refreshSlackCard(muted.client, target);
    expect(muted.invoke).not.toHaveBeenCalled();
  });

  it("marks a deleted item's card and clears its thread and bell rows", async () => {
    const { client, invoke, deleted } = fakeClient({ thread_ts: "C1|1.1", muted: true });
    await retireSlackItem(client, target);
    expect(invoke.mock.calls[0][1].body).toMatchObject({ removed: true, updateOnly: true });
    expect(deleted).toEqual(["slack_items:p1", "user_notifications:/social-posts/p1"]);
  });
});

describe("bell wording", () => {
  it("shows status names, not database values", () => {
    const notice = getNotificationFromEvent({
      type: "blog_writer_status_changed",
      contentType: "blog",
      contentId: "b1",
      newValue: "pending_review",
      actor: "u",
      contentTitle: "T",
      timestamp: 1,
    });
    expect(notice.message).toBe("T writer stage changed to Awaiting Writing Review");
  });
});
