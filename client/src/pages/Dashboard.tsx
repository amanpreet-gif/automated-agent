import { ArrowRight, Bot, MessageSquare, Plus, Workflow } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge, Card, EmptyState, ErrorNote, PageHeader, Spinner, resetGlassPointer, trackGlassPointer } from "../components/ui";
import { useAuth } from "../contexts/AuthContext";
import { useResource } from "../hooks/useResource";
import { getDashboard } from "../services/endpoints";
import type { ConnectionStatus } from "../types";
import { ACTION_LABELS, dueLabel, formatDateTime } from "../utils/format";

const statusTone = (s: ConnectionStatus) => (s === "connected" ? "ok" : s === "error" ? "danger" : s === "pending" ? "warn" : "neutral");

export default function Dashboard() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useResource(getDashboard);
  const name = (user?.user_metadata?.full_name as string | undefined)?.split(" ")[0] ?? user?.email?.split("@")[0] ?? "there";

  if (loading) return <Spinner label="Loading dashboard" />;
  if (error || !data) return <ErrorNote message={error ?? "No data"} onRetry={reload} />;

  const { tasks } = data;
  const parts = [
    { label: "Pending", value: tasks.pending, color: "bg-warn" },
    { label: "In progress", value: tasks.in_progress, color: "bg-accent" },
    { label: "Completed", value: tasks.completed, color: "bg-ok" },
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title={`Welcome back, ${name}`} subtitle="COMMAND OVERVIEW · Your work and automations in real time." />

      <div onPointerMove={trackGlassPointer} onPointerLeave={resetGlassPointer}
        className="liquid-glass liquid-glass-interactive mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface/45 p-4">
        <Bot className="size-5 text-accent" aria-hidden />
        <div className="flex-1">
          <p className="text-sm font-medium">AI assistant</p>
          <p className="text-xs text-muted">
            {data.ai.configured ? `Ready · ${data.ai.provider} · ${data.ai.model}` : "Not configured. Add GROQ_API_KEY to server/.env."}
          </p>
        </div>
        <Badge tone={data.ai.configured ? "ok" : "warn"}>{data.ai.configured ? "Online" : "Needs setup"}</Badge>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Total tasks", value: tasks.total }, { label: "Pending", value: tasks.pending },
          { label: "Completed", value: tasks.completed }, { label: "Active automations", value: data.activeAutomations },
        ].map((s, index) => (
          <Card key={s.label} interactive className={`relative overflow-hidden !p-4 ${index === 0 ? "border-accent/20" : ""}`}>
            <div className="absolute right-0 top-0 h-12 w-px bg-gradient-to-b from-accent/35 to-transparent" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{s.label}</p>
            <p className="mt-2 font-display text-4xl font-bold">{s.value}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Card interactive>
            <h2 className="font-display text-lg font-semibold">Task progress</h2>
            {tasks.total === 0 ? (
              <p className="mt-3 text-sm text-muted">No tasks yet. Create one or ask the assistant to.</p>
            ) : (
              <>
                <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-line" role="img"
                  aria-label={parts.map((p) => `${p.value} ${p.label}`).join(", ")}>
                  {parts.map((p) => p.value > 0 && <div key={p.label} className={p.color} style={{ width: `${(p.value / tasks.total) * 100}%` }} />)}
                </div>
                <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                  {parts.map((p) => (
                    <li key={p.label} className="flex items-center gap-2"><span className={`size-2.5 rounded-full ${p.color}`} />{p.label} <span className="text-muted">{p.value}</span></li>
                  ))}
                </ul>
              </>
            )}
          </Card>

          <Card interactive>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">Recent activity</h2>
              <Link to="/activity" className="flex items-center gap-1 text-sm text-accent">View all <ArrowRight className="size-3.5" /></Link>
            </div>
            {data.recentActivity.length === 0 ? (
              <p className="mt-3 text-sm text-muted">Nothing yet. Activity appears as you use the app.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {data.recentActivity.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium">{ACTION_LABELS[a.action] ?? a.action}</p>
                      <p className="truncate text-muted">{a.description}</p>
                    </div>
                    <time className="shrink-0 text-xs text-muted">{formatDateTime(a.created_at)}</time>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card interactive>
            <h2 className="font-display text-lg font-semibold">Upcoming reminders</h2>
            {data.reminders.length === 0 ? (
              <p className="mt-3 text-sm text-muted">Nothing due in the next 7 days.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {data.reminders.map((t) => {
                  const due = dueLabel(t.due_date);
                  return (
                    <li key={t.id} className="flex items-center justify-between gap-3 text-sm">
                      <span className="truncate">{t.title}</span>
                      <span className={due.overdue ? "shrink-0 text-danger" : "shrink-0 text-muted"}>{due.text}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card interactive>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">Integrations</h2>
              <Link to="/integrations" className="text-sm text-accent">Manage</Link>
            </div>
            <ul className="mt-3 space-y-2">
              {data.integrations.map((i) => (
                <li key={i.provider} className="flex items-center justify-between text-sm">
                  <span>{i.name}</span><Badge tone={statusTone(i.connection_status)}>{i.connection_status}</Badge>
                </li>
              ))}
            </ul>
          </Card>

          <Card glass={false} className="!border-0 !bg-transparent !p-0">
            <h2 className="font-display text-lg font-semibold">Quick actions</h2>
            <div className="mt-3 grid gap-2">
              <Link to="/chat" onPointerMove={trackGlassPointer} onPointerLeave={resetGlassPointer} className="liquid-glass-control flex items-center gap-2 rounded-lg border border-line/80 bg-surface/35 px-3 py-2.5 text-sm text-muted hover:text-ink"><MessageSquare className="size-4 text-accent" /> Ask the assistant</Link>
              <Link to="/tasks?new=1" onPointerMove={trackGlassPointer} onPointerLeave={resetGlassPointer} className="liquid-glass-control flex items-center gap-2 rounded-lg border border-line/80 bg-surface/35 px-3 py-2.5 text-sm text-muted hover:text-ink"><Plus className="size-4 text-accent" /> Add a task</Link>
              <Link to="/automations" onPointerMove={trackGlassPointer} onPointerLeave={resetGlassPointer} className="liquid-glass-control flex items-center gap-2 rounded-lg border border-line/80 bg-surface/35 px-3 py-2.5 text-sm text-muted hover:text-ink"><Workflow className="size-4 text-accent" /> Run an automation</Link>
            </div>
          </Card>
        </div>
      </div>
      {tasks.total === 0 && data.activeAutomations === 0 && (
        <div className="mt-6"><EmptyState title="Start with one task" hint="Add a task, or tell the assistant 'create a follow-up task for tomorrow' and approve its proposal." /></div>
      )}
    </div>
  );
}
