import { ChevronDown, Pencil, Play, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Badge, Button, Card, EmptyState, ErrorNote, Field, Modal, PageHeader, Spinner, cx, inputClass } from "../components/ui";
import { useResource } from "../hooks/useResource";
import { createAutomation, executeAutomation, listAutomationLogs, listAutomations, updateAutomation } from "../services/endpoints";
import type { Automation, AutomationLog } from "../types";
import { formatDateTime } from "../utils/format";

const LOG_TONE = { success: "ok", failed: "danger", running: "warn" } as const;

function AutomationForm({ item, onSaved, onClose }: { item: Automation | null; onSaved: () => void; onClose: () => void }) {
  const [name, setName] = useState(item?.name ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [workflowId, setWorkflowId] = useState(item?.workflow_id ?? "");
  const [webhook, setWebhook] = useState(item?.webhook_reference ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const input = { name: name.trim(), description: description.trim() || null, workflow_id: workflowId.trim() || null, webhook_reference: webhook.trim() || null };
    try {
      if (item) await updateAutomation(item.id, input); else await createAutomation(input);
      onSaved();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save"); setBusy(false); }
  }

  return (
    <Modal title={item ? "Edit automation" : "New automation"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name"><input className={inputClass} required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
        <Field label="Description"><textarea className={inputClass} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <Field label="n8n webhook path" hint="Only the path from your n8n Webhook node, for example task-reminder. Not the full URL.">
          <input className={inputClass} value={webhook} onChange={(e) => setWebhook(e.target.value)} placeholder="task-reminder" />
        </Field>
        <Field label="n8n workflow ID (optional)"><input className={inputClass} value={workflowId} onChange={(e) => setWorkflowId(e.target.value)} /></Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>{item ? "Save changes" : "Create automation"}</Button>
        </div>
      </form>
    </Modal>
  );
}

function History({ id, refreshKey }: { id: string; refreshKey: number }) {
  const { data, loading, error } = useResource(() => listAutomationLogs(id), [id, refreshKey]);
  if (loading) return <Spinner label="Loading history" />;
  if (error) return <ErrorNote message={error} />;
  if (!data || data.length === 0) return <p className="py-3 text-sm text-muted">No runs yet.</p>;
  return (
    <ul className="divide-y divide-line">
      {data.map((l: AutomationLog) => (
        <li key={l.id} className="py-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <Badge tone={LOG_TONE[l.execution_status]}>{l.execution_status}</Badge>
            <time className="text-xs text-muted">{formatDateTime(l.executed_at)}</time>
          </div>
          {l.error_message && <p className="mt-1 text-danger">{l.error_message}</p>}
          {l.execution_result != null && (
            <pre className="mt-1 max-h-32 overflow-auto rounded-md bg-bg p-2 text-xs text-muted">{JSON.stringify(l.execution_result, null, 2)}</pre>
          )}
        </li>
      ))}
    </ul>
  );
}

export default function Automations() {
  const { data, loading, error, reload } = useResource(listAutomations);
  const [editing, setEditing] = useState<Automation | null>(null);
  const [creating, setCreating] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [rowError, setRowError] = useState<Record<string, string>>({});
  const [refreshKey, setRefreshKey] = useState(0);

  async function run(a: Automation) {
    setRunning(a.id); setRowError((e) => ({ ...e, [a.id]: "" }));
    try { await executeAutomation(a.id); }
    catch (e) { setRowError((x) => ({ ...x, [a.id]: e instanceof Error ? e.message : "Run failed" })); }
    finally { setRunning(null); setRefreshKey((k) => k + 1); reload(); }
  }
  async function toggle(a: Automation) {
    try { await updateAutomation(a.id, { status: a.status === "active" ? "disabled" : "active" }); reload(); }
    catch (e) { setRowError((x) => ({ ...x, [a.id]: e instanceof Error ? e.message : "Update failed" })); }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Automations" subtitle="Workflows in n8n that the assistant can run for you, after you approve."
        actions={<Button onClick={() => setCreating(true)}><Plus className="size-4" /> New automation</Button>} />

      {loading ? <Spinner label="Loading automations" /> : error ? <ErrorNote message={error} onRetry={reload} /> :
        !data || data.length === 0 ? (
          <EmptyState title="No automations yet" hint="Import a workflow from the n8n/workflows folder, then add its webhook path here." action={<Button onClick={() => setCreating(true)}>Add an automation</Button>} />
        ) : (
          <div className="space-y-4">
            {data.map((a) => (
              <Card key={a.id} className="!p-0">
                <div className="flex flex-wrap items-center gap-3 p-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-lg font-semibold">{a.name}</p>
                      <Badge tone={a.status === "active" ? "ok" : "neutral"}>{a.status === "active" ? "Enabled" : "Disabled"}</Badge>
                      {a.last_execution && <Badge tone={LOG_TONE[a.last_execution.execution_status]}>Last run: {a.last_execution.execution_status}</Badge>}
                    </div>
                    {a.description && <p className="mt-0.5 text-sm text-muted">{a.description}</p>}
                    <p className="mt-1 text-xs text-muted">Webhook: {a.webhook_reference ?? "not set"}</p>
                  </div>
                  <Button variant="secondary" onClick={() => void toggle(a)}>{a.status === "active" ? "Disable" : "Enable"}</Button>
                  <Button onClick={() => void run(a)} loading={running === a.id}
                    disabled={a.status !== "active" || a.webhook_reference === "master-ai-automation"}>
                    <Play className="size-4" /> {a.webhook_reference === "master-ai-automation" ? "Action required" : "Run now"}
                  </Button>
                  <button aria-label={`Edit ${a.name}`} onClick={() => setEditing(a)} className="rounded-md p-2 text-muted hover:bg-accent-soft"><Pencil className="size-4" /></button>
                </div>
                {a.webhook_reference === "master-ai-automation" && (
                  <p className="px-5 pb-4 text-xs text-muted">This workflow needs an action and its parameters. Start Gmail checks in Integrations or request an action through the Assistant.</p>
                )}
                {rowError[a.id] && <div className="px-5 pb-4"><ErrorNote message={rowError[a.id]} /></div>}
                <button onClick={() => setExpanded(expanded === a.id ? null : a.id)} aria-expanded={expanded === a.id}
                  className="flex w-full items-center gap-2 border-t border-line px-5 py-3 text-sm text-muted hover:text-ink">
                  <ChevronDown className={cx("size-4 transition-transform", expanded === a.id && "rotate-180")} /> Execution history
                </button>
                {expanded === a.id && <div className="border-t border-line px-5"><History id={a.id} refreshKey={refreshKey} /></div>}
              </Card>
            ))}
          </div>
        )}

      {(creating || editing) && (
        <AutomationForm item={editing} onClose={() => { setCreating(false); setEditing(null); }}
          onSaved={() => { setCreating(false); setEditing(null); reload(); }} />
      )}
    </div>
  );
}
