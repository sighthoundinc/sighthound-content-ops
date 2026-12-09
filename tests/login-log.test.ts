import { forgetLoggedLogins, shouldLogLogin } from "@/lib/login-log";
import { isQuickViewExpired, QUICK_VIEW_MAX_AGE_MS } from "@/lib/quick-view";

function tabStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    get length() {
      return data.size;
    },
    key: (index: number) => Array.from(data.keys())[index] ?? null,
  };
}

describe("shouldLogLogin", () => {
  it("logs the first session of a tab once, not every token refresh", () => {
    const tab = tabStorage();
    expect(shouldLogLogin("user-a", false, tab)).toBe(true);
    expect(shouldLogLogin("user-a", false, tab)).toBe(false);
    expect(shouldLogLogin("user-a", false, tab)).toBe(false);
  });

  it("counts a different person in the same tab separately", () => {
    const tab = tabStorage();
    shouldLogLogin("user-a", false, tab);
    expect(shouldLogLogin("user-b", false, tab)).toBe(true);
  });

  it("does not record a login while an admin is viewing as someone", () => {
    const tab = tabStorage();
    expect(shouldLogLogin("user-b", true, tab)).toBe(false);
    // and the real first sign-in is still counted afterwards
    expect(shouldLogLogin("user-b", false, tab)).toBe(true);
  });

  it("falls back to once per page load when storage is blocked", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(shouldLogLogin("user-c", false, blocked)).toBe(true);
    expect(shouldLogLogin("user-c", false, blocked)).toBe(false);
  });

  it("counts the next sign-in after signing out", () => {
    const tab = tabStorage();
    shouldLogLogin("user-a", false, tab);
    forgetLoggedLogins(tab);
    expect(shouldLogLogin("user-a", false, tab)).toBe(true);
  });
});

describe("quick view expiry", () => {
  const started = "2026-12-09T10:00:00.000Z";
  const at = (ms: number) => Date.parse(started) + ms;

  it("stays valid inside the limit and expires after it", () => {
    expect(isQuickViewExpired({ startedAt: started }, at(QUICK_VIEW_MAX_AGE_MS - 1))).toBe(false);
    expect(isQuickViewExpired({ startedAt: started }, at(QUICK_VIEW_MAX_AGE_MS + 1))).toBe(true);
  });
});
