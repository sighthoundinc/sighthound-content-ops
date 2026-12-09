"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { shouldSendNotification } from "@/lib/notification-helpers";
import { getUserNotificationPreferencesWithCache } from "@/lib/notification-preferences-cache";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import type { NotificationInput, NotificationType } from "@/lib/notification-types";

// Re-export for convenience
export type { NotificationInput, NotificationType } from "@/lib/notification-types";

type NotificationItem = {
  id: string;
  sourceId: string | null;
  type: NotificationType;
  title: string;
  message: string;
  href: string | null;
  createdAt: number;
  read: boolean;
  cleared: boolean;
};

interface NotificationsContextValue {
  notifications: NotificationItem[];
  clearedNotifications: NotificationItem[];
  allNotifications: NotificationItem[];
  unreadCount: number;
  pushNotification: (notification: NotificationInput) => Promise<void>;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  clearNotification: (id: string) => void;
  clearAll: () => void;
  restoreNotification: (id: string) => void;
  restoreAllCleared: () => void;
}

const NotificationsContext = createContext<NotificationsContextValue | null>(
  null
);

const NOTIFICATION_LIMIT = 200;
const DUPLICATE_WINDOW_MS = 30_000;
const notificationKey = (n: NotificationInput) =>
  `${n.type}|${n.title}|${n.message}|${n.href ?? ""}`;
const NOTIFICATION_STORAGE_KEY_PREFIX = "notifications:v2";

function getStorageKey(userId: string) {
  return `${NOTIFICATION_STORAGE_KEY_PREFIX}:${userId}`;
}

function createId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function NotificationsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [userIdCache, setUserIdCache] = useState<string | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const lastLocalNotices = useRef(new Map<string, number>());

  useEffect(() => {
    const hydrate = async () => {
      const supabase = getSupabaseBrowserClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData?.session?.user?.id ?? null;
      setUserIdCache(userId);
      if (!userId) {
        setNotifications([]);
        setIsHydrated(true);
        return;
      }
      if (typeof window === "undefined") {
        setIsHydrated(true);
        return;
      }
      const stored = window.localStorage.getItem(getStorageKey(userId));
      if (!stored) {
        setNotifications([]);
        setIsHydrated(true);
        return;
      }
      try {
        const parsed = JSON.parse(stored) as NotificationItem[];
        if (!Array.isArray(parsed)) {
          setNotifications([]);
          setIsHydrated(true);
          return;
        }
        setNotifications(
          parsed
            .filter(
              (item): item is NotificationItem =>
                Boolean(item?.id) &&
                typeof item.type === "string" &&
                typeof item.title === "string" &&
                typeof item.message === "string" &&
                typeof item.createdAt === "number"
            )
            .slice(0, NOTIFICATION_LIMIT)
        );
      } catch {
        setNotifications([]);
      }
      setIsHydrated(true);
    };
    void hydrate();
  }, []);

  useEffect(() => {
    if (!isHydrated || !userIdCache || typeof window === "undefined") {
      return;
    }
    const serialized = JSON.stringify(notifications);
    // An unchanged value fires no storage event, which stops two tabs echoing.
    if (window.localStorage.getItem(getStorageKey(userIdCache)) === serialized) {
      return;
    }
    window.localStorage.setItem(getStorageKey(userIdCache), serialized);
  }, [isHydrated, notifications, userIdCache]);

  // Another tab saved: take its state (it is the latest writer) and keep any
  // item only this tab has seen, so two tabs never wipe each other's changes.
  useEffect(() => {
    if (!userIdCache) return;
    const onStorage = (event: StorageEvent) => {
      if (event.key !== getStorageKey(userIdCache) || !event.newValue) return;
      try {
        const remote = JSON.parse(event.newValue) as NotificationItem[];
        if (!Array.isArray(remote)) return;
        setNotifications((previous) => {
          const remoteIds = new Set(remote.map((item) => item.id));
          return [...remote, ...previous.filter((item) => !remoteIds.has(item.id))]
            .sort((a, b) => b.createdAt - a.createdAt)
            .slice(0, NOTIFICATION_LIMIT);
        });
      } catch {
        // A malformed value is ignored; this tab keeps its own state.
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [userIdCache]);

  const upsertNotification = useCallback(
    (notification: NotificationInput) => {
      const sourceId = notification.sourceId ?? notification.metadata?.sourceId ?? null;
      const fallbackId = createId();
      const nextNotification: NotificationItem = {
        id: sourceId ?? fallbackId,
        sourceId,
        type: notification.type,
        title: notification.title,
        message: notification.message,
        href: notification.href ?? null,
        createdAt: notification.timestamp ?? Date.now(),
        read: false,
        cleared: false,
      };
      setNotifications((previous) => {
        const existingIndex = sourceId
          ? previous.findIndex((item) => item.sourceId === sourceId)
          : -1;
        if (existingIndex === -1) {
          return [nextNotification, ...previous].slice(0, NOTIFICATION_LIMIT);
        }
        const existing = previous[existingIndex];
        const merged: NotificationItem = {
          ...existing,
          type: nextNotification.type,
          title: nextNotification.title,
          message: nextNotification.message,
          href: nextNotification.href,
          createdAt: nextNotification.createdAt,
        };
        const next = [...previous];
        next.splice(existingIndex, 1);
        return [merged, ...next].slice(0, NOTIFICATION_LIMIT);
      });
    },
    []
  );

  /**
   * Enhanced pushNotification with automatic preference enforcement.
   * This is the ONLY place notifications enter the system.
   * All emissions are automatically filtered by user preferences.
   */
  const pushNotification = useCallback(
    async (notification: NotificationInput) => {
      try {
        let userId = userIdCache;
        if (!userId) {
          // Resolve session only when cache is empty to avoid repeated network/storage calls.
          const supabase = getSupabaseBrowserClient();
          const { data: sessionData } = await supabase.auth.getSession();
          userId = sessionData?.session?.user?.id ?? null;
          if (userId) {
            setUserIdCache(userId);
          }
        }

        // Check preferences before emitting
        if (userId) {
          try {
            const preferences =
              await getUserNotificationPreferencesWithCache(userId);

            // Enforce preferences - skip notification if not allowed
            if (!shouldSendNotification(notification.type, preferences, userId)) {
              // Silently skip - user has disabled this notification type
              return;
            }
          } catch (error) {
            // On preference check failure, log but continue (fail-open)
            console.warn(
              "Could not check notification preferences, allowing notification",
              { userId, type: notification.type, error }
            );
          }
        }

        // The same notice twice within seconds is a double click or a retry.
        if (
          !notification.sourceId &&
          !notification.metadata?.sourceId &&
          (lastLocalNotices.current.get(notificationKey(notification)) ?? 0) >
            Date.now() - DUPLICATE_WINDOW_MS
        ) {
          return;
        }
        lastLocalNotices.current.set(notificationKey(notification), Date.now());

        // Create and emit notification
        upsertNotification(notification);
      } catch (error) {
        // If anything goes wrong with enforcement, still allow notification
        // (better to over-notify than under-notify)
        console.error("Error in notification enforcement, proceeding", error);
        const next: NotificationItem = {
          id: createId(),
          sourceId: notification.sourceId ?? notification.metadata?.sourceId ?? null,
          type: notification.type,
          title: notification.title,
          message: notification.message,
          href: notification.href ?? null,
          createdAt: notification.timestamp ?? Date.now(),
          read: false,
          cleared: false,
        };
        setNotifications((previous) =>
          [next, ...previous].slice(0, NOTIFICATION_LIMIT)
        );
      }
    },
    [upsertNotification, userIdCache]
  );

  // Notifications other people's actions created for this user. Their read and
  // cleared state lives on the server row, so it follows the person to every
  // tab and device; this browser only caches it.
  const seenServerIds = useRef(new Set<string>());
  const serverIds = useRef(new Set<string>());
  const notificationsRef = useRef<NotificationItem[]>([]);
  notificationsRef.current = notifications;

  const saveToServer = useCallback(
    async (ids: string[], change: { read?: boolean; cleared?: boolean }) => {
      const mine = ids.filter((id) => serverIds.current.has(id));
      if (mine.length === 0) return;
      const { data } = await getSupabaseBrowserClient().auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;
      await fetch("/api/users/notifications", {
        method: "PATCH",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ ids: mine.slice(0, 200), ...change }),
      }).catch(() => undefined);
    },
    []
  );

  useEffect(() => {
    if (!isHydrated || !userIdCache) return;
    const sync = async () => {
      // Before the migration the two state columns do not exist: fall back.
      type Row = Record<string, string | null>;
      const supabase = getSupabaseBrowserClient();
      const withState = await supabase
        .from("user_notifications")
        .select("id,type,title,message,href,created_at,read_at,cleared_at")
        .eq("user_id", userIdCache)
        .order("created_at", { ascending: false })
        .limit(20);
      const data: Row[] | null = withState.error
        ? (
            await supabase
              .from("user_notifications")
              .select("id,type,title,message,href,created_at")
              .eq("user_id", userIdCache)
              .order("created_at", { ascending: false })
              .limit(20)
          ).data
        : withState.data;
      const flags = new Map<string, { read: boolean; cleared: boolean }>();
      for (const row of (data ?? []).reverse()) {
        const id = row.id as string;
        serverIds.current.add(id);
        if ("read_at" in row) {
          flags.set(id, { read: Boolean(row.read_at), cleared: Boolean(row.cleared_at) });
        }
        if (seenServerIds.current.has(id)) continue;
        seenServerIds.current.add(id);
        await pushNotification({
          sourceId: id,
          type: row.type as NotificationType,
          title: row.title as string,
          message: row.message as string,
          href: row.href ?? undefined,
          timestamp: Date.parse(row.created_at as string),
        });
      }
      if (flags.size > 0) {
        setNotifications((previous) =>
          previous.map((item) => {
            const state = item.sourceId ? flags.get(item.sourceId) : undefined;
            return state ? { ...item, ...state } : item;
          })
        );
      }
    };
    void sync();
    // shortcut: polling, move to Supabase realtime if a minute is too slow.
    const timer = window.setInterval(() => void sync(), 60_000);
    return () => window.clearInterval(timer);
  }, [isHydrated, userIdCache, pushNotification]);

  const markAsRead = useCallback(
    (id: string) => {
      setNotifications((previous) =>
        previous.map((notification) =>
          notification.id === id ? { ...notification, read: true } : notification
        )
      );
      void saveToServer([id], { read: true });
    },
    [saveToServer]
  );

  const restoreNotification = useCallback(
    (id: string) => {
      setNotifications((previous) =>
        previous.map((notification) =>
          notification.id === id ? { ...notification, cleared: false } : notification
        )
      );
      void saveToServer([id], { cleared: false });
    },
    [saveToServer]
  );

  const restoreAllCleared = useCallback(() => {
    void saveToServer(
      notificationsRef.current.filter((item) => item.cleared).map((item) => item.id),
      { cleared: false }
    );
    setNotifications((previous) =>
      previous.map((notification) => ({ ...notification, cleared: false }))
    );
  }, [saveToServer]);

  const visibleNotifications = useMemo(
    () => notifications.filter((notification) => !notification.cleared),
    [notifications]
  );
  const clearedNotifications = useMemo(
    () => notifications.filter((notification) => notification.cleared),
    [notifications]
  );

  const markAllAsRead = useCallback(() => {
    void saveToServer(
      notificationsRef.current.filter((item) => !item.cleared && !item.read).map((item) => item.id),
      { read: true }
    );
    setNotifications((previous) =>
      previous.map((notification) =>
        notification.cleared ? notification : { ...notification, read: true }
      )
    );
  },[saveToServer]);

  const clearNotification = useCallback(
    (id: string) => {
      setNotifications((previous) =>
        previous.map((notification) =>
          notification.id === id ? { ...notification, cleared: true } : notification
        )
      );
      void saveToServer([id], { cleared: true });
    },
    [saveToServer]
  );

  const clearAll = useCallback(() => {
    void saveToServer(
      notificationsRef.current.filter((item) => !item.cleared).map((item) => item.id),
      { cleared: true }
    );
    setNotifications((previous) =>
      previous.map((notification) => ({ ...notification, cleared: true }))
    );
  },[saveToServer]);

  const unreadCount = useMemo(
    () =>
      visibleNotifications.filter((notification) => !notification.read).length,
    [visibleNotifications]
  );

  const value: NotificationsContextValue = {
    notifications: visibleNotifications,
    clearedNotifications,
    allNotifications: notifications,
    unreadCount,
    pushNotification,
    markAsRead,
    markAllAsRead,
    clearNotification,
    clearAll,
    restoreNotification,
    restoreAllCleared,
  };

  return (
    <NotificationsContext.Provider value={value}>
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationsContext);
  if (!context) {
    throw new Error(
      "useNotifications must be used inside NotificationsProvider."
    );
  }
  return context;
}
