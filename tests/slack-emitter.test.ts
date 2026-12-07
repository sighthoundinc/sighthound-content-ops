import { emitWorkflowSlackEvent } from "@/lib/server-slack-emitter";

function fakeClient(item: { muted?: boolean; thread_ts?: string } | null = null) {
  const upsert = jest.fn().mockResolvedValue({ error: null });
  const invoke = jest.fn().mockResolvedValue({ data: { ts: "111.222" }, error: null });
  const client = {
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: table === "slack_items" ? item : null }),
        }),
        in: async () => ({ data: [], error: null }),
      }),
      upsert,
    }),
    functions: { invoke },
  };
  return { client: client as never, invoke, upsert };
}

const event = { eventType: "published" as const, blogId: "b1", title: "T", site: "SH" };

describe("emitWorkflowSlackEvent", () => {
  beforeAll(() => {
    process.env.SLACK_NOTIFY_SECRET = "test-secret";
  });

  it("skips disabled events and muted items", async () => {
    const off = fakeClient();
    await emitWorkflowSlackEvent(off.client, { ...event, eventType: "blog_created" });
    const muted = fakeClient({ muted: true });
    await emitWorkflowSlackEvent(muted.client, event);
    expect(off.invoke).not.toHaveBeenCalled();
    expect(muted.invoke).not.toHaveBeenCalled();
  });

  it("sends the secret and remembers the first message as the item's thread", async () => {
    const { client, invoke, upsert } = fakeClient();
    await emitWorkflowSlackEvent(client, event);
    expect(invoke.mock.calls[0][1].headers).toEqual({ "x-slack-notify-secret": "test-secret" });
    expect(upsert).toHaveBeenCalledWith(
      { content_id: "b1", thread_ts: "111.222" },
      { onConflict: "content_id" }
    );
  });

  it("replies in the existing thread", async () => {
    const { client, invoke, upsert } = fakeClient({ thread_ts: "9.9" });
    await emitWorkflowSlackEvent(client, event);
    expect(invoke.mock.calls[0][1].body.threadTs).toBe("9.9");
    expect(upsert).not.toHaveBeenCalled();
  });
});
