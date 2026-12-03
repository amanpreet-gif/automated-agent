import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import type { InboxItem } from "../types";
import { pollInbox as requestInboxPoll } from "../services/endpoints";
import { supabase } from "../services/supabase";

const POLL_INTERVAL_MS = 5 * 60 * 1000;

export function useInbox() {
  const { user } = useAuth();
  const [items, setItems] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [polling, setPolling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const pollInProgress = useRef(false);

  const reload = useCallback(async () => {
    if (!user) {
      setItems([]);
      setLoading(false);
      return;
    }
    setError(null);
    const { data, error: queryError } = await supabase.from("inbox_items").select("*")
      .eq("user_id", user.id)
      .neq("status", "skipped")
      .neq("status", "dismissed")
      .order("created_at", { ascending: false })
      .limit(50);
    if (queryError) {
      setError("Could not load inbox items.");
      setLoading(false);
      return;
    }
    setItems((data ?? []) as InboxItem[]);
    setLoading(false);
  }, [user]);

  const pollNow = useCallback(async () => {
    if (!user || pollInProgress.current) return;
    pollInProgress.current = true;
    setPolling(true);
    try {
      await requestInboxPoll();
      await reload();
    } catch {
      // Poll failures are intentionally quiet; the last-checked label still reflects the attempt.
    } finally {
      setLastChecked(new Date());
      setPolling(false);
      pollInProgress.current = false;
    }
  }, [reload, user]);

  useEffect(() => {
    if (!user) {
      setItems([]);
      setLoading(false);
      return;
    }
    void reload();
    if (document.visibilityState === "visible") void pollNow();
    const channel = supabase.channel(`inbox-${user.id}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "inbox_items",
        filter: `user_id=eq.${user.id}`,
      }, () => { void reload(); })
      .subscribe();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void pollNow();
    }, POLL_INTERVAL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void pollNow();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      void supabase.removeChannel(channel);
    };
  }, [pollNow, reload, user]);

  const pendingCount = items.filter((item) => item.status === "pending_approval").length;
  return { items, loading, polling, error, lastChecked, pendingCount, reload, pollNow };
}

export type InboxContextValue = ReturnType<typeof useInbox>;
