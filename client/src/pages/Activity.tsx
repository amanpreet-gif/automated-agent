import { useState } from "react";
import { Badge, Card, EmptyState, ErrorNote, PageHeader, Spinner, cx, resetGlassPointer, trackGlassPointer } from "../components/ui";
import { useResource } from "../hooks/useResource";
import { listActivity } from "../services/endpoints";
import { ACTION_LABELS, formatDateTime } from "../utils/format";

const TONE = { success: "ok", error: "danger", pending: "warn" } as const;
const FILTERS = ["all", "success", "pending", "error"] as const;

export default function Activity() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const { data, loading, error, reload } = useResource(() => listActivity(filter === "all" ? undefined : filter), [filter]);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Activity" subtitle="Every command, AI decision, approval, run and error, newest first." />
      <div className="mb-4 flex gap-2">
        {FILTERS.map((f) => (
          <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f}
            className={cx("rounded-full border px-3 py-1 text-sm capitalize", filter === f ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-ink")}>{f}</button>
        ))}
      </div>
      {loading ? <Spinner label="Loading activity" /> : error ? <ErrorNote message={error} onRetry={reload} /> :
        !data || data.length === 0 ? <EmptyState title="No activity yet" hint="Chat with the assistant or run an automation and it will show up here." /> : (
          <Card glass={false} className="space-y-2 !border-0 !bg-transparent !p-0">
            {data.map((a) => (
              <div key={a.id} onPointerMove={trackGlassPointer} onPointerLeave={resetGlassPointer}
                className="liquid-glass liquid-glass-interactive flex items-start gap-4 rounded-xl border border-line bg-surface/45 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{ACTION_LABELS[a.action] ?? a.action}</p>
                  <p className="break-words text-sm text-muted">{a.description}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Badge tone={TONE[a.status]}>{a.status}</Badge>
                  <time className="text-xs text-muted">{formatDateTime(a.created_at)}</time>
                </div>
              </div>
            ))}
          </Card>
        )}
    </div>
  );
}
