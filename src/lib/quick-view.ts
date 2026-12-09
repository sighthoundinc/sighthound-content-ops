export const QUICK_VIEW_STORAGE_KEY =
  "sighthound.quick_view_admin_session_v1";

// A forgotten snapshot holds the admin's login tokens, so it is dropped after this.
export const QUICK_VIEW_MAX_AGE_MS = 2 * 60 * 60 * 1000;

export type QuickViewSnapshot = {
  adminAccessToken: string;
  adminRefreshToken: string;
  adminUserId: string;
  adminDisplayName: string;
  targetUserId: string;
  targetDisplayName: string;
  startedAt: string;
};

function isQuickViewSnapshot(value: unknown): value is QuickViewSnapshot {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as Partial<QuickViewSnapshot>;
  return (
    typeof candidate.adminAccessToken === "string" &&
    typeof candidate.adminRefreshToken === "string" &&
    typeof candidate.adminUserId === "string" &&
    typeof candidate.adminDisplayName === "string" &&
    typeof candidate.targetUserId === "string" &&
    typeof candidate.targetDisplayName === "string" &&
    typeof candidate.startedAt === "string"
  );
}

/**
 * An expired snapshot is still returned, so the shell can see an admin is
 * still signed in as someone and end that session, rather than leaving them
 * acting as that person with no banner.
 */
export function isQuickViewExpired(snapshot: Pick<QuickViewSnapshot, "startedAt">, now = Date.now()) {
  return now - Date.parse(snapshot.startedAt) > QUICK_VIEW_MAX_AGE_MS;
}

export function readQuickViewSnapshot() {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(QUICK_VIEW_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!isQuickViewSnapshot(parsed)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveQuickViewSnapshot(snapshot: QuickViewSnapshot) {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(QUICK_VIEW_STORAGE_KEY, JSON.stringify(snapshot));
}

export function clearQuickViewSnapshot() {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.removeItem(QUICK_VIEW_STORAGE_KEY);
}

/** Tell the server the admin is back, for the audit record. Best effort. */
export async function recordQuickViewEnd(accessToken: string, targetUserId: string) {
  try {
    await fetch("/api/admin/quick-view", {
      method: "DELETE",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ targetUserId }),
    });
  } catch {
    // The admin is already back; a missing end record must not block that.
  }
}
