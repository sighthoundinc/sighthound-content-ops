import { NextRequest } from "next/server";

import { PATCH } from "@/app/api/users/profile/route";
import { authenticateRequest } from "@/lib/server-permissions";

jest.mock("@/lib/server-permissions", () => ({
  authenticateRequest: jest.fn(),
  hasPermission: () => true,
}));

const ADMIN = "11111111-1111-4111-8111-111111111111";
const LEAVER = "22222222-2222-4222-8222-222222222222";

function setup(wasActive: boolean) {
  const updates: string[] = [];
  const updateUserById = jest.fn().mockResolvedValue({ error: null });
  const from = (table: string) => {
    let patch: Record<string, unknown> | null = null;
    const chain: Record<string, unknown> = {};
    for (const name of ["select", "eq", "neq", "in"]) chain[name] = () => chain;
    chain.update = (value: Record<string, unknown>) => {
      patch = value;
      updates.push(`${table}:${Object.keys(value).join(",")}`);
      return chain;
    };
    chain.maybeSingle = async () => ({ data: { is_active: wasActive }, error: null });
    chain.single = async () => ({ data: patch, error: null });
    chain.then = (resolve: (value: unknown) => void) => resolve({ error: null });
    return chain;
  };
  (authenticateRequest as jest.Mock).mockResolvedValue({
    context: { userId: ADMIN, adminClient: { from, auth: { admin: { updateUserById } } } },
  });
  return { updates, updateUserById };
}

const patchUser = (targetUserId: string, isActive: boolean) =>
  PATCH(
    new NextRequest("http://localhost/api/users/profile", {
      method: "PATCH",
      body: JSON.stringify({ targetUserId, isActive }),
    })
  );

describe("deactivating a user", () => {
  it("blocks sign-in and hands open work to the admin", async () => {
    const { updates, updateUserById } = setup(true);
    expect((await patchUser(LEAVER, false)).status).toBe(200);
    expect(updateUserById).toHaveBeenCalledWith(LEAVER, { ban_duration: "876000h" });
    expect(updates).toEqual(
      expect.arrayContaining(["blogs:writer_id", "social_posts:reviewer_user_id"])
    );
  });

  it("does nothing extra when the active state is unchanged", async () => {
    const { updates, updateUserById } = setup(true);
    await patchUser(LEAVER, true);
    expect(updateUserById).not.toHaveBeenCalled();
    expect(updates).toEqual(["profiles:is_active"]);
  });

  it("refuses to deactivate yourself", async () => {
    setup(true);
    expect((await patchUser(ADMIN, false)).status).toBe(400);
  });
});
