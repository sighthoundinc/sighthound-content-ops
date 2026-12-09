import { NextRequest } from "next/server";

import { middleware } from "@/middleware";
import { hasSupabaseAuthCookieNames } from "@/lib/middleware-auth";
import { passwordSchema } from "@/lib/password-policy";

describe("session cookie detection", () => {
  it("accepts the session cookie and its chunks", () => {
    expect(hasSupabaseAuthCookieNames(["sb-abcdefghijklmnopqrst-auth-token"])).toBe(true);
    expect(hasSupabaseAuthCookieNames(["sb-abc-auth-token.0", "sb-abc-auth-token.1"])).toBe(true);
  });

  it("ignores junk sb- cookies and the OAuth code verifier", () => {
    expect(hasSupabaseAuthCookieNames(["sb-anything"])).toBe(false);
    expect(hasSupabaseAuthCookieNames(["sb-abc-auth-token-code-verifier"])).toBe(false);
    expect(hasSupabaseAuthCookieNames(["session", "theme"])).toBe(false);
  });
});

describe("middleware without Supabase settings", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it("refuses protected pages instead of letting a cookie holder through", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const request = new NextRequest("http://localhost/dashboard", {
      headers: { cookie: "sb-abcdefghijklmnopqrst-auth-token=anything" },
    });
    const response = await middleware(request);
    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location") ?? "").pathname).toBe("/login");
  });

  it("still lets /login through", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    const response = await middleware(new NextRequest("http://localhost/login"));
    expect(response.headers.get("location")).toBeNull();
  });
});

describe("admin-set password policy", () => {
  it("accepts a long mixed password", () => {
    expect(passwordSchema.safeParse("Correct-Horse-42").success).toBe(true);
  });

  it.each([
    ["too short", "Ab1!short"],
    ["no uppercase", "lowercase-only-42!"],
    ["no lowercase", "UPPERCASE-ONLY-42!"],
    ["no number", "No-Digits-Here-Ok!"],
    ["no symbol", "NoSymbolsHere42ab"],
    ["too long", `Aa1!${"x".repeat(130)}`],
  ])("rejects a password that is %s", (_name, value) => {
    expect(passwordSchema.safeParse(value).success).toBe(false);
  });
});
