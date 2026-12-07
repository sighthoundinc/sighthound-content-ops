import { recordInAppNotifications } from "@/lib/in-app-notify";

function fakeClient(owners: Record<string, string | null>) {
  const insert = jest.fn().mockResolvedValue({ error: null });
  const client = {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: owners }) }) }),
      insert,
    }),
  };
  return { client: client as never, insert };
}

const base = { blogId: "b1", title: "T", actorUserId: "me" };
const recipients = (insert: jest.Mock) =>
  insert.mock.calls[0][0].map((row: { user_id: string }) => row.user_id);

describe("bell notifications", () => {
  it("tells the assignee, never the person acting", async () => {
    const { client, insert } = fakeClient({});
    await recordInAppNotifications(client, {
      ...base,
      eventType: "writer_assigned",
      targetUserIds: ["writer"],
    });
    expect(recipients(insert)).toEqual(["writer"]);

    insert.mockClear();
    await recordInAppNotifications(client, {
      ...base,
      eventType: "writer_assigned",
      targetUserIds: ["me"],
    });
    expect(insert).not.toHaveBeenCalled();
  });

  it("sends comments to every other owner once", async () => {
    const { client, insert } = fakeClient({
      created_by: "me",
      writer_id: "w",
      publisher_id: "w",
    });
    await recordInAppNotifications(client, {
      ...base,
      eventType: "blog_comment_created",
      targetUserIds: [undefined],
    });
    expect(recipients(insert)).toEqual(["w"]);
  });
});
