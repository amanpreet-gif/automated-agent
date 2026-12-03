import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Badge, Button, Card, EmptyState, ErrorNote, PageHeader, Spinner, inputClass } from "../components/ui";
import { useInbox, type InboxContextValue } from "../hooks/useInbox";
import { approveInboxItem, dismissInboxItem } from "../services/endpoints";
import type { InboxItem } from "../types";

function receivedAt(value: string | null): string {
  if (!value) return "Time unknown";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Time unknown" : date.toLocaleString();
}

function statusTone(status: InboxItem["status"]): "neutral" | "ok" | "warn" | "danger" {
  if (status === "sent") return "ok";
  if (status === "failed") return "danger";
  if (status === "sending" || status === "drafting") return "warn";
  return "neutral";
}

export default function Inbox() {
  const inbox = useOutletContext<InboxContextValue>();
  const { items, loading, polling, error, lastChecked, pollNow, reload } = inbox;
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [busyItem, setBusyItem] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const pending = items.filter((item) => item.status === "pending_approval");
  const completed = items.filter((item) => item.status === "sent" || item.status === "failed");
  const processing = items.filter((item) => item.status === "drafting" || item.status === "sending");

  async function approve(item: InboxItem) {
    setBusyItem(item.id);
    setActionError(null);
    try {
      await approveInboxItem(item.id, replies[item.id] ?? item.suggested_reply ?? "");
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not approve this reply.");
      await reload();
    } finally {
      setBusyItem(null);
    }
  }

  async function dismiss(item: InboxItem) {
    setBusyItem(item.id);
    setActionError(null);
    try {
      await dismissInboxItem(item.id);
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not dismiss this item.");
      await reload();
    } finally {
      setBusyItem(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Smart Inbox"
        subtitle="Review AI reply suggestions before anything is sent."
        actions={<Button variant="secondary" loading={polling} onClick={() => void pollNow()}>Check now</Button>}
      />
      <p className="mb-4 text-xs text-muted">
        {lastChecked ? `Last checked ${lastChecked.toLocaleTimeString()}` : "Inbox has not been checked yet."}
      </p>
      {error && <div className="mb-4"><ErrorNote message={error} onRetry={() => void reload()} /></div>}
      {actionError && <div className="mb-4"><ErrorNote message={actionError} /></div>}

      {loading ? <Spinner label="Loading inbox" /> : items.length === 0 ? (
        <EmptyState
          title="No inbox items yet"
          hint="Check your inbox to look for recent unread email and prepare reply suggestions."
          action={<Button loading={polling} onClick={() => void pollNow()}>Check now</Button>}
        />
      ) : (
        <div className="space-y-8">
          {pending.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-xl font-semibold">Needs your approval ({pending.length})</h2>
              {pending.map((item) => (
                <Card key={item.id} className="border-2 border-dashed border-accent/60">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold">{item.sender_name || item.sender_email || "Unknown sender"}</p>
                      {item.sender_name && item.sender_email && <p className="text-xs text-muted">{item.sender_email}</p>}
                    </div>
                    <p className="text-xs text-muted">{receivedAt(item.received_at)}</p>
                  </div>
                  <h3 className="mt-3 text-sm font-semibold">{item.subject || "(no subject)"}</h3>
                  {item.snippet && <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{item.snippet}</p>}
                  <label className="mt-4 block">
                    <span className="mb-1 block text-sm font-medium">Suggested reply (editable)</span>
                    <textarea
                      className={`${inputClass} min-h-36 resize-y`}
                      maxLength={5000}
                      value={replies[item.id] ?? item.suggested_reply ?? ""}
                      onChange={(event) => setReplies((current) => ({ ...current, [item.id]: event.target.value }))}
                    />
                  </label>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      loading={busyItem === item.id}
                      disabled={busyItem !== null && busyItem !== item.id}
                      onClick={() => void approve(item)}
                    >Approve and send</Button>
                    <Button variant="secondary" disabled={busyItem !== null} onClick={() => void dismiss(item)}>Dismiss</Button>
                  </div>
                </Card>
              ))}
            </section>
          )}

          {completed.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-xl font-semibold">Recent replies</h2>
              {completed.map((item) => (
                <Card key={item.id}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{item.sender_name || item.sender_email || "Unknown sender"}</p>
                      <p className="mt-1 text-sm">{item.subject || "(no subject)"}</p>
                    </div>
                    <Badge tone={statusTone(item.status)}>{item.status}</Badge>
                  </div>
                  <p className="mt-2 text-xs text-muted">{receivedAt(item.received_at)}</p>
                  {item.suggested_reply && <p className="mt-3 whitespace-pre-wrap text-sm">{item.suggested_reply}</p>}
                  {item.error_message && <p className="mt-3 text-sm text-danger">{item.error_message}</p>}
                </Card>
              ))}
            </section>
          )}

          {processing.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-xl font-semibold">In progress</h2>
              {processing.map((item) => (
                <Card key={item.id} className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">{item.sender_name || item.sender_email || "Unknown sender"}</p>
                    <p className="text-sm">{item.subject || "(no subject)"}</p>
                  </div>
                  <Badge tone={statusTone(item.status)}>{item.status}</Badge>
                </Card>
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
