import { Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { Badge, Button, Card, EmptyState, ErrorNote, Field, Modal, PageHeader, Spinner, cx, inputClass, resetGlassPointer, trackGlassPointer } from "../components/ui";
import { useResource } from "../hooks/useResource";
import { createTask, deleteTask, listTasks, updateTask } from "../services/endpoints";
import type { Priority, Task, TaskInput, TaskStatus } from "../types";
import { dueLabel, fromInputDate, toInputDate } from "../utils/format";

const STATUS_LABEL: Record<TaskStatus, string> = { pending: "Pending", in_progress: "In progress", completed: "Completed" };
const PRIORITY_TONE = { high: "danger", medium: "warn", low: "neutral" } as const;

function TaskForm({ task, onSaved, onClose }: { task: Task | null; onSaved: () => void; onClose: () => void }) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [priority, setPriority] = useState<Priority>(task?.priority ?? "medium");
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? "pending");
  const [due, setDue] = useState(toInputDate(task?.due_date ?? null));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const input: TaskInput = { title: title.trim(), description: description.trim() || null, priority, status, due_date: fromInputDate(due) };
    try {
      if (task) await updateTask(task.id, input); else await createTask(input);
      onSaved();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save"); setBusy(false); }
  }

  return (
    <Modal title={task ? "Edit task" : "New task"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Title"><input className={inputClass} required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus /></Field>
        <Field label="Description"><textarea className={inputClass} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Priority">
            <select className={inputClass} value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
            </select>
          </Field>
          <Field label="Status">
            <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
              {Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Due date"><input className={inputClass} type="date" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
        {error && <ErrorNote message={error} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>{task ? "Save changes" : "Create task"}</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function Tasks() {
  const [filter, setFilter] = useState<TaskStatus | "all">("all");
  const [editing, setEditing] = useState<Task | null>(null);
  const [creating, setCreating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const { data: tasks, loading, error, reload } = useResource(() => listTasks(filter === "all" ? undefined : filter), [filter]);

  useEffect(() => {
    if (params.get("new")) { setCreating(true); setParams({}, { replace: true }); }
  }, [params, setParams]);

  async function setStatus(t: Task, status: TaskStatus) {
    setActionError(null);
    try { await updateTask(t.id, { status }); reload(); } catch (e) { setActionError(e instanceof Error ? e.message : "Update failed"); }
  }
  async function remove(t: Task) {
    if (!window.confirm(`Delete "${t.title}"? This cannot be undone.`)) return;
    setActionError(null);
    try { await deleteTask(t.id); reload(); } catch (e) { setActionError(e instanceof Error ? e.message : "Delete failed"); }
  }

  const tabs: (TaskStatus | "all")[] = ["all", "pending", "in_progress", "completed"];

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Tasks" subtitle="Everything you need to get done. The assistant can add tasks here once you approve them."
        actions={<Button onClick={() => setCreating(true)}><Plus className="size-4" /> New task</Button>} />

      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Filter by status">
        {tabs.map((t) => (
          <button key={t} role="tab" aria-selected={filter === t} onClick={() => setFilter(t)}
            className={cx("rounded-full border px-3 py-1 text-sm", filter === t ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-ink")}>
            {t === "all" ? "All" : STATUS_LABEL[t]}
          </button>
        ))}
      </div>

      {actionError && <div className="mb-4"><ErrorNote message={actionError} /></div>}
      {loading ? <Spinner label="Loading tasks" /> : error ? <ErrorNote message={error} onRetry={reload} /> :
        !tasks || tasks.length === 0 ? (
          <EmptyState title={filter === "all" ? "No tasks yet" : `No ${STATUS_LABEL[filter as TaskStatus].toLowerCase()} tasks`}
            hint="Create a task to start tracking your work." action={<Button onClick={() => setCreating(true)}>Create a task</Button>} />
        ) : (
          <Card glass={false} className="space-y-2 !border-0 !bg-transparent !p-0">
            {tasks.map((t) => {
              const due = dueLabel(t.due_date);
              return (
                <div key={t.id} onPointerMove={trackGlassPointer} onPointerLeave={resetGlassPointer}
                  className="liquid-glass liquid-glass-interactive flex flex-wrap items-center gap-3 rounded-xl border border-line/70 px-4 py-4">
                  <div className="min-w-0 flex-1">
                    <p className={cx("font-medium", t.status === "completed" && "text-muted line-through")}>{t.title}</p>
                    {t.description && <p className="mt-0.5 line-clamp-2 text-sm text-muted">{t.description}</p>}
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <Badge tone={PRIORITY_TONE[t.priority]}>{t.priority}</Badge>
                      <span className={cx("text-xs", due.overdue && t.status !== "completed" ? "text-danger" : "text-muted")}>{due.text}</span>
                    </div>
                  </div>
                  <select aria-label={`Status of ${t.title}`} value={t.status} onChange={(e) => void setStatus(t, e.target.value as TaskStatus)}
                    className="rounded-md border border-line bg-bg px-2 py-1.5 text-sm">
                    {Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                  <button aria-label={`Edit ${t.title}`} onClick={() => setEditing(t)} className="rounded-md p-2 text-muted hover:bg-accent-soft"><Pencil className="size-4" /></button>
                  <button aria-label={`Delete ${t.title}`} onClick={() => void remove(t)} className="rounded-md p-2 text-muted hover:bg-danger/10 hover:text-danger"><Trash2 className="size-4" /></button>
                </div>
              );
            })}
          </Card>
        )}

      {(creating || editing) && (
        <TaskForm task={editing} onClose={() => { setCreating(false); setEditing(null); }}
          onSaved={() => { setCreating(false); setEditing(null); reload(); }} />
      )}
    </div>
  );
}
