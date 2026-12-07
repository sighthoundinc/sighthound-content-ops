import { NextRequest } from "next/server";

import { GET, PUT } from "@/app/api/slack/mute/route";
import { authenticateRequest } from "@/lib/server-permissions";

jest.mock("@/lib/server-permissions", () => ({ authenticateRequest: jest.fn() }));

const ID = "00000000-0000-4000-8000-000000000001";
const upsert = jest.fn(async () => ({ error: null }));
const client = {
  from: (table: string) => ({
    upsert,
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({
          data:
            table === "blogs"
              ? { writer_id: "writer", publisher_id: "publisher", created_by: "creator" }
              : null,
          error: null,
        }),
      }),
    }),
  }),
};

function signedInAs(userId: string, role = "writer") {
  jest.mocked(authenticateRequest).mockResolvedValue({
    context: { userId, profile: { role }, adminClient: client },
  } as unknown as Awaited<ReturnType<typeof authenticateRequest>>);
}
const get = () => GET(new NextRequest(`http://localhost/api/slack/mute?contentId=${ID}`));
const mute = () =>
  PUT(
    new NextRequest("http://localhost/api/slack/mute", {
      method: "PUT",
      body: JSON.stringify({ contentId: ID, muted: true }),
    })
  );

describe("Slack mute access", () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    ["writer", "writer"],
    ["publisher", "publisher"],
    ["someone-else", "admin"],
  ])("lets %s (%s role) mute", async (userId, role) => {
    signedInAs(userId, role);
    expect((await (await get()).json()).available).toBe(true);
    expect((await mute()).status).toBe(200);
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["stranger", "writer"],
    ["writer", "viewer"],
  ])("hides and refuses for %s (%s role)", async (userId, role) => {
    signedInAs(userId, role);
    expect((await (await get()).json()).available).toBe(false);
    expect((await mute()).status).toBe(403);
    expect(upsert).not.toHaveBeenCalled();
  });
});
