// A "login" is recorded once per person per browser tab. Supabase reports the
// same session again every time the token renews (about hourly) and whenever a
// tab regains focus, and each of those used to count as a new login.
const KEY_PREFIX = "relay:login-logged:";
const fallbackSeen = new Set<string>();

type TabStorage = Pick<Storage, "getItem" | "setItem">;

export function shouldLogLogin(
  userId: string,
  quickViewActive: boolean,
  storage?: TabStorage | null
): boolean {
  // An admin viewing as someone is not that person signing in.
  if (quickViewActive) return false;
  const key = `${KEY_PREFIX}${userId}`;
  try {
    const store = storage ?? (typeof window !== "undefined" ? window.sessionStorage : null);
    if (store) {
      if (store.getItem(key)) return false;
      store.setItem(key, "1");
      return true;
    }
  } catch {
    // Storage blocked: fall back to this page load only.
  }
  if (fallbackSeen.has(key)) return false;
  fallbackSeen.add(key);
  return true;
}

/** Signing out starts a new login count: the next sign-in in this tab is logged. */
export function forgetLoggedLogins(storage?: (TabStorage & { removeItem(key: string): void; length: number; key(index: number): string | null }) | null) {
  fallbackSeen.clear();
  try {
    const store = storage ?? (typeof window !== "undefined" ? window.sessionStorage : null);
    if (!store) return;
    const keys: string[] = [];
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i);
      if (key?.startsWith(KEY_PREFIX)) keys.push(key);
    }
    keys.forEach((key) => store.removeItem(key));
  } catch {
    // Storage blocked: nothing was stored.
  }
}
