import { logAccessEvent } from "@/lib/access-logging";

const NEW_USER = "22222222-2222-4222-8222-222222222222";
const ADMIN = "11111111-1111-4111-8111-111111111111";

let tokenValid = true;
let priorLogins = 0;
let person: Record<string, unknown> = {};
const notices: Array<Record<string, unknown>> = [];

jest.mock("@/lib/supabase/server", () => ({
  createAnonServerClient: () => ({
    auth: { getUser: async () => ({ data: { user: tokenValid ? { id: "22222222-2222-4222-8222-222222222222" } : null } }) },
  }),
  createAdminClient: () => ({
    from: (table: string) => {
      const c: Record<string, unknown> = {};
      c.select = () => c;
      c.eq = () => c;
      c.or = () => Promise.resolve({ data: [{ id: "11111111-1111-4111-8111-111111111111" }] });
      c.maybeSingle = async () => ({ data: person, error: null });
      c.insert = (rows: unknown) => {
        if (table === "user_notifications") notices.push(...(rows as Array<Record<string, unknown>>));
        return Promise.resolve({ error: null });
      };
      // count query on access_logs
      c.then = (resolve: (value: unknown) => void) => resolve({ count: priorLogins, error: null });
      return c;
    },
  }),
}));

beforeEach(() => {
  notices.length = 0;
  tokenValid = true;
  priorLogins = 0;
  person = { full_name: "New Person", email: "n@sighthound.com", role: "viewer", user_roles: ["viewer"] };
});

describe("first sign-in of a new viewer", () => {
  it("tells the admins once", async () => {
    await logAccessEvent("token", "login");
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ user_id: ADMIN, href: "/settings" });
  });

  it("stays quiet on later sign-ins", async () => {
    priorLogins = 3;
    await logAccessEvent("token", "login");
    expect(notices).toHaveLength(0);
  });

  it("stays quiet for people who are not viewers", async () => {
    person = { ...person, role: "writer", user_roles: ["writer"] };
    await logAccessEvent("token", "login");
    expect(notices).toHaveLength(0);
  });

  it("does not run for dashboard visits", async () => {
    await logAccessEvent("token", "dashboard_visit");
    expect(notices).toHaveLength(0);
  });

  it("ignores a token the server cannot verify", async () => {
    tokenValid = false;
    await logAccessEvent("forged", "login");
    expect(notices).toHaveLength(0);
  });
});
