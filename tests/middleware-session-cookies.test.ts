import { NextRequest } from "next/server";

import { middleware } from "@/middleware";

type CookieWrite = { name: string; value: string; options?: Record<string, unknown> };
type CookieConfig = {
  getAll?: () => Array<{ name: string; value: string }>;
  setAll?: (cookies: CookieWrite[]) => void;
  // Deprecated per-cookie API, kept so the test also runs the old middleware.
  set?: (name: string, value: string, options?: Record<string, unknown>) => void;
  remove?: (name: string, options?: Record<string, unknown>) => void;
};

// Same dispatch as @supabase/ssr: setAll when given, else set/remove one by one.
function writeCookies(config: CookieConfig, cookies: CookieWrite[]) {
  if (config.setAll) {
    config.setAll(cookies);
    return;
  }
  for (const { name, value, options } of cookies) {
    if (value) config.set?.(name, value, options);
    else config.remove?.(name, options);
  }
}

let cookieConfig: CookieConfig | null = null;
let refreshOnGetUser = true;

jest.mock("@supabase/ssr", () => ({
  createServerClient: jest.fn((_url: string, _key: string, options: { cookies: CookieConfig }) => {
    cookieConfig = options.cookies;
    return {
      auth: {
        getUser: jest.fn(async () => {
          if (refreshOnGetUser) {
            // What @supabase/ssr does after a token refresh: drop stale
            // chunks, then write every chunk of the new session.
            if (cookieConfig) writeCookies(cookieConfig, [
              { name: "sb-ref-auth-token", value: "", options: { maxAge: 0 } },
              { name: "sb-ref-auth-token.0", value: "chunk-zero", options: { path: "/" } },
              { name: "sb-ref-auth-token.1", value: "chunk-one", options: { path: "/" } },
            ]);
          }
          return { data: { user: { id: "user-1" } }, error: null };
        }),
      },
    };
  }),
}));

beforeAll(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
});

function pageRequest(path: string) {
  return new NextRequest(`https://relay.test${path}`, {
    headers: { cookie: "sb-ref-auth-token=old-session" },
  });
}

describe("middleware session cookies", () => {
  it("sends every refreshed session chunk to the browser on one response", async () => {
    refreshOnGetUser = true;
    const response = await middleware(pageRequest("/ideas"));
    expect(response.status).toBe(200);
    const written = Object.fromEntries(
      response.cookies.getAll().map((cookie) => [cookie.name, cookie.value])
    );
    expect(written).toEqual({
      "sb-ref-auth-token": "",
      "sb-ref-auth-token.0": "chunk-zero",
      "sb-ref-auth-token.1": "chunk-one",
    });
  });

  it("lets a signed-in page request through without a redirect", async () => {
    refreshOnGetUser = false;
    const response = await middleware(pageRequest("/calendar"));
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });
});
