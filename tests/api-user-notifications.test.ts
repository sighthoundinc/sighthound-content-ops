import { NextRequest } from "next/server";

import { PATCH } from "@/app/api/users/notifications/route";
import { authenticateRequest } from "@/lib/server-permissions";

jest.mock("@/lib/server-permissions", () => ({ authenticateRequest: jest.fn() }));

const ID = "00000000-0000-4000-8000-000000000001";
const calls: Array<[string, unknown]> = [];
const query = {
  update: (values: unknown) => {
    calls.push(["update", values]);
    return query;
  },
  in: () => query,
  eq: async (column: string, value: string) => {
    calls.push([column, value]);
    return { error: null };
  },
};

const patch = (body: unknown) =>
  PATCH(
    new NextRequest("http://localhost/api/users/notifications", {
      method: "PATCH",
      body: JSON.stringify(body),
    })
  );

beforeEach(() => {
  calls.length = 0;
  jest.mocked(authenticateRequest).mockResolvedValue({
    context: { userId: "me", profile: { role: "writer" }, adminClient: { from: () => query } },
  } as unknown as Awaited<ReturnType<typeof authenticateRequest>>);
});

describe("PATCH /api/users/notifications", () => {
  it("changes only the caller's own rows", async () => {
    const response = await patch({ ids: [ID], read: true });
    expect(response.status).toBe(200);
    expect(calls).toContainEqual(["user_id", "me"]);
    expect(calls[0][1]).toMatchObject({ read_at: expect.any(String) });
  });

  it("undoes clearing, and refuses an empty change", async () => {
    await patch({ ids: [ID], cleared: false });
    expect(calls[0][1]).toEqual({ cleared_at: null });
    expect((await patch({ ids: [ID] })).status).toBe(400);
  });
});
