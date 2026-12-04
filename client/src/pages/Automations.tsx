import { ChevronDown, Pencil, Play, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Badge, Button, Card, EmptyState, ErrorNote, Field, Modal, PageHeader, Spinner, cx, inputClass } from "../components/ui";
import { useResource } from "../hooks/useResource";
import { createAutomation, executeAutomation, listAutomationLogs, listAutomations, updateAutomation } from "../services/endpoints";
import type { Automation, AutomationLog } from "../types";
import { formatDateTime } from "../utils/format";

const LOG_TONE = { success: "ok", failed: "danger", running: "warn" } as const;
const MASTER_ACTIONS = [
  "create_reminder", "update_reminder", "delete_reminder", "process_scheduled_reminders",
  "execute_approved_task", "gmail_search", "gmail_read", "gmail_draft", "gmail_reply",
  "gmail_send", "gmail_archive", "gmail_mark_read", "whatsapp_send", "sms_send", "call_request",
] as const;

function MasterActionForm({ disabled, loading, onRun }: {
  disabled: boolean;
  loading: boolean;
  onRun: (input: Record<string, unknown>) => void;
}) {
  const [action, setAction] = useState<(typeof MASTER_ACTIONS)[number] | "">("");
  const [parameters, setParameters] = useState("{}");
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(parameters);
    } catch {
      setError("Parameters must be valid JSON.");
      return;
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      setError("Parameters must be a JSON object.");
      return;
    }
    if (!action) {
      setError("Choose an action before running this automation.");
      return;
    }
    const input = parsed as Record<string, unknown>;
    if (action === "gmail_search") {
      const query = input.query;
      if (typeof query !== "string" || !query.trim()) {
        setError("Gmail search requires a non-empty query.");
        return;
      }
      if (query.length > 500) {
        setError("Gmail search query must be 500 characters or fewer.");
        return;
      }
    }
    onRun({ ...input, action });
  }

  return (
    <form onSubmit={submit} className="space-y-3 border-t border-line px-5 py-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Action">
          <select className={inputClass} value={action} onChange={(e) => setAction(e.target.value as typeof action)} required>
            <option value="">Choose an action…</option>
            {MASTER_ACTIONS.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </Field>
        <Field label="Action parameters (JSON)" hint='For Gmail search: {"query":"newer_than:1d","max_results":1}. Leave as {} only for actions that need no parameters.'>
          <textarea className={inputClass} rows={3} value={parameters} onChange={(e) => setParameters(e.target.value)} />
        </Field>
      </div>
      {error && <ErrorNote message={error} />}
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted">Approval-required actions still need valid approval through the workflow.</p>
        <Button type="submit" loading={loading} disabled={disabled || !action}>
          <Play className="size-4" /> Run action
        </Button>
      </div>
    </form>
  );
}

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

  async function run(a: Automation, input?: Record<string, unknown>) {
    setRunning(a.id); setRowError((e) => ({ ...e, [a.id]: "" }));
    try { await executeAutomation(a.id, input); }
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
              <Card key={a.id} interactive className="!p-0">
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
                  {a.webhook_reference !== "master-ai-automation" && (
                    <Button onClick={() => void run(a)} loading={running === a.id} disabled={a.status !== "active"}>
                      <Play className="size-4" /> Run now
                    </Button>
                  )}
                  <button aria-label={`Edit ${a.name}`} onClick={() => setEditing(a)} className="rounded-md p-2 text-muted hover:bg-accent-soft"><Pencil className="size-4" /></button>
                </div>
                {a.webhook_reference === "master-ai-automation" && (
                  <MasterActionForm
                    disabled={a.status !== "active"}
                    loading={running === a.id}
                    onRun={(input) => void run(a, input)}
                  />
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
