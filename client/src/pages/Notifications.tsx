import { useState } from "react";
import { Link } from "react-router-dom";
import { Badge, Button, Card, EmptyState, ErrorNote, PageHeader, Spinner, resetGlassPointer, trackGlassPointer } from "../components/ui";
import { useNotifications } from "../hooks/useNotifications";
import { markNotificationRead } from "../services/endpoints";

export default function Notifications() {
  const { notifications, loading, error, reload } = useNotifications();
  const [actionError, setActionError] = useState<string | null>(null);

  async function markRead(id: string) {
    try {
      await markNotificationRead(id);
      setActionError(null);
      window.dispatchEvent(new Event("notifications:updated"));
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not mark notification as read.");
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Notifications" subtitle="In-app reminders and updates." />
      {error && <div className="mb-4"><ErrorNote message={error} onRetry={() => void reload()} /></div>}
      {actionError && <div className="mb-4"><ErrorNote message={actionError} /></div>}
      {loading ? <Spinner label="Loading notifications" /> : notifications.length === 0 ? (
        <EmptyState title="No notifications" hint="Inbox follow-up reminders and other updates will appear here." />
      ) : (
        <Card glass={false} className="space-y-2 !border-0 !bg-transparent !p-0">
          {notifications.map((notification) => {
            const inboxFollowUp = notification.metadata.type === "inbox_follow_up";
            return (
              <article key={notification.id} onPointerMove={trackGlassPointer} onPointerLeave={resetGlassPointer}
                className="liquid-glass liquid-glass-interactive flex flex-wrap items-start gap-3 rounded-xl border border-line bg-surface/45 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold">{notification.title}</h2>
                    {!notification.read_at && <Badge tone="accent">New</Badge>}
                  </div>
                  {notification.body && <p className="mt-1 text-sm text-muted">{notification.body}</p>}
                  <time className="mt-2 block text-xs text-muted">{new Date(notification.created_at).toLocaleString()}</time>
                  {inboxFollowUp && (
                    <Link to="/inbox" className="mt-2 inline-block text-sm font-medium text-accent">Review Smart Inbox</Link>
                  )}
                </div>
                {!notification.read_at && (
                  <Button variant="secondary" onClick={() => void markRead(notification.id)}>Mark read</Button>
                )}
              </article>
            );
          })}
        </Card>
      )}
    </div>
  );
}
