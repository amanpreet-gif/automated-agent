export const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "No due date";

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** "Overdue by 2 days", "Due today", "Due in 3 days" */
export function dueLabel(iso: string | null): { text: string; overdue: boolean } {
  if (!iso) return { text: "No due date", overdue: false };
  const days = Math.round((new Date(iso).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
  if (days < 0) return { text: `Overdue by ${-days} day${days === -1 ? "" : "s"}`, overdue: true };
  if (days === 0) return { text: "Due today", overdue: false };
  if (days === 1) return { text: "Due tomorrow", overdue: false };
  return { text: `Due in ${days} days`, overdue: false };
}

export const toInputDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-CA") : "");
/** Noon local time avoids the date shifting across timezones. */
export const fromInputDate = (d: string) => (d ? new Date(`${d}T12:00:00`).toISOString() : null);

export const ACTION_LABELS: Record<string, string> = {
  user_command: "Command", ai_decision: "AI decision", action_approved: "Approved action", action_rejected: "Dismissed action",
  task_created: "Task created", task_updated: "Task updated", task_deleted: "Task deleted",
  automation_created: "Automation created", automation_executed: "Automation started", automation_result: "Automation result",
  integration_checked: "Integration check", integration_disconnected: "Integration disconnected", error: "Error",
};
