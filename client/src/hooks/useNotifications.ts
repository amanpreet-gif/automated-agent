import { useCallback, useEffect, useState } from "react";
import { listNotifications } from "../services/endpoints";
import type { NotificationItem } from "../types";

const REFRESH_INTERVAL_MS = 60_000;

export function useNotifications() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setNotifications(await listNotifications());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
    const onNotificationsUpdated = () => { void reload(); };
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void reload();
    }, REFRESH_INTERVAL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void reload();
    };
    window.addEventListener("notifications:updated", onNotificationsUpdated);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("notifications:updated", onNotificationsUpdated);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [reload]);

  const unreadCount = notifications.filter((notification) => !notification.read_at).length;
  return { notifications, loading, error, unreadCount, reload };
}
