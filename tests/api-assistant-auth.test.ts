import { NextRequest } from "next/server";

import { POST } from "@/app/api/ai/assistant/route";
import { getGeminiGuidance } from "@/app/api/ai/utils/gemini-client";
import { resolveActiveProfileContext } from "@/lib/server-permissions";

const getUser = jest.fn();
jest.mock("@supabase/supabase-js", () => ({
  createClient: jest.fn(() => ({ auth: { getUser } })),
}));
jest.mock("@/lib/server-permissions", () => ({
  resolveActiveProfileContext: jest.fn(),
}));
jest.mock("@/app/api/ai/utils/gemini-client", () => ({
  getGeminiGuidance: jest.fn(),
}));

function ask() {
  return POST(
    new NextRequest("http://localhost/api/ai/assistant", {
      method: "POST",
      headers: { authorization: "Bearer not-a-real-token", "content-type": "application/json" },
      // The body claims to be an admin; it must not be believed.
      body: JSON.stringify({ entityType: "workspace", userId: "someone", userRole: "admin" }),
    })
  );
}

describe("Ask AI identity", () => {
  beforeEach(() => jest.clearAllMocks());

  it("rejects a token Supabase does not recognise, before any AI call", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: "invalid JWT" } });
    const response = await ask();
    expect(response.status).toBe(401);
    expect(resolveActiveProfileContext).not.toHaveBeenCalled();
    expect(getGeminiGuidance).not.toHaveBeenCalled();
  });

  it("rejects a valid token with no active profile", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "real-user" } }, error: null });
    jest.mocked(resolveActiveProfileContext).mockResolvedValue(null);
    const response = await ask();
    expect(response.status).toBe(401);
    expect(getGeminiGuidance).not.toHaveBeenCalled();
  });
});
