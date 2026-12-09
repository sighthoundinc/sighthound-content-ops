import { NextRequest } from "next/server";

import { PATCH as patchProfile } from "@/app/api/users/profile/route";
import { PATCH as patchIntegrations } from "@/app/api/users/integrations/route";
import { DELETE as endQuickView, POST as startQuickView } from "@/app/api/admin/quick-view/route";
import { authenticateRequest } from "@/lib/server-permissions";

jest.mock("@/lib/server-permissions", () => ({
  authenticateRequest: jest.fn(),
  hasPermission: () => true,
}));

const ADMIN = "11111111-1111-4111-8111-111111111111";
const MEMBER = "22222222-2222-4222-8222-222222222222";
const req = (url: string, method: string, body: unknown) =>
  new NextRequest(`http://localhost${url}`, { method, body: JSON.stringify(body) });

function chain(result: Record<string, unknown>) {
  const c: Record<string, unknown> = {};
  for (const name of ["select", "eq", "insert", "upsert", "update"]) c[name] = () => c;
  c.single = async () => ({ data: result, error: null });
  c.maybeSingle = async () => ({ data: result, error: null });
  c.then = (resolve: (value: unknown) => void) => resolve({ error: null });
  return c;
}

describe("profile roles", () => {
  it("refuses an empty role list instead of reporting success", async () => {
    (authenticateRequest as jest.Mock).mockResolvedValue({
      context: { userId: ADMIN, adminClient: { from: () => chain({}) } },
    });
    const res = await patchProfile(req("/api/users/profile", "PATCH", { targetUserId: MEMBER, userRoles: [] }));
    expect(res.status).toBe(400);
  });
});

describe("connected services", () => {
  const setup = (providers: string[]) => {
    const upsert = jest.fn(() => chain({ google_connected: true }));
    (authenticateRequest as jest.Mock).mockResolvedValue({
      context: {
        userId: MEMBER,
        adminClient: {
          from: () => ({ upsert }),
          auth: { admin: { getUserById: async () => ({ data: { user: { identities: providers.map((provider) => ({ provider })) } }, error: null }) } },
        },
      },
    });
    return upsert;
  };

  it("will not mark a service connected that the account never signed in with", async () => {
    const upsert = setup(["slack_oidc"]);
    const res = await patchIntegrations(req("/api/users/integrations", "PATCH", { google_connected: true }));
    expect(res.status).toBe(400);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("allows connecting a linked service and always allows disconnecting", async () => {
    setup(["google"]);
    expect((await patchIntegrations(req("/api/users/integrations", "PATCH", { google_connected: true }))).status).toBe(200);
    setup([]);
    expect((await patchIntegrations(req("/api/users/integrations", "PATCH", { slack_connected: false }))).status).toBe(200);
  });
});

describe("quick view audit", () => {
  const setup = (insertError: unknown) => {
    const inserted: Array<Record<string, unknown>> = [];
    const adminClient = {
      from: (table: string) => {
        if (table === "access_logs") {
          return {
            insert: (row: Record<string, unknown>) => {
              inserted.push(row);
              return Promise.resolve({ error: insertError });
            },
          };
        }
        return chain({ id: MEMBER, email: "m@sighthound.com", full_name: "M", role: "writer", user_roles: ["writer"], is_active: true });
      },
      auth: { admin: { generateLink: async () => ({ data: { properties: { hashed_token: "tok" } }, error: null }) } },
    };
    (authenticateRequest as jest.Mock).mockResolvedValue({
      context: { userId: ADMIN, profile: { role: "admin", user_roles: ["admin"] }, adminClient },
    });
    return inserted;
  };

  it("records who viewed as whom before starting", async () => {
    const inserted = setup(null);
    const res = await startQuickView(req("/api/admin/quick-view", "POST", { targetUserId: MEMBER }));
    expect(res.status).toBe(200);
    expect(inserted[0]).toMatchObject({
      user_id: ADMIN,
      event_type: "quick_view",
      details: { action: "start", target_user_id: MEMBER },
    });
  });

  it("refuses to start when the record cannot be written", async () => {
    setup({ message: "constraint" });
    const res = await startQuickView(req("/api/admin/quick-view", "POST", { targetUserId: MEMBER }));
    expect(res.status).toBe(500);
  });

  it("records the return", async () => {
    const inserted = setup(null);
    expect((await endQuickView(req("/api/admin/quick-view", "DELETE", { targetUserId: MEMBER }))).status).toBe(200);
    expect(inserted[0]).toMatchObject({ event_type: "quick_view", details: { action: "end" } });
  });
});
