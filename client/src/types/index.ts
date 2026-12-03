export type Priority = "low" | "medium" | "high";
export type TaskStatus = "pending" | "in_progress" | "completed";

export interface Task {
  id: string; title: string; description: string | null; priority: Priority;
  status: TaskStatus; due_date: string | null; created_at: string; updated_at: string;
}
export interface TaskInput {
  title: string; description?: string | null; priority: Priority; status: TaskStatus; due_date?: string | null;
}

export interface Conversation { id: string; title: string; created_at: string; updated_at: string }

export type ActionStatus = "proposed" | "executing" | "executed" | "failed" | "rejected" | null;
export interface MessageMetadata {
  intent?: string; application?: string; plan?: string[]; requires_workflow?: boolean;
  action?: { type: "create_task" | "trigger_automation" | "gmail_operation"; params: Record<string, unknown> } | null;
  action_label?: string; action_status?: ActionStatus; action_error?: string; kind?: string;
  gmail_result?: unknown;
}
export interface Message {
  id: string; conversation_id: string; role: "user" | "assistant" | "system";
  content: string; metadata: MessageMetadata; created_at: string;
}

export interface AutomationLog {
  id: string; automation_id: string; execution_status: "running" | "success" | "failed";
  execution_result: unknown; error_message: string | null; executed_at: string;
}
export interface Automation {
  id: string; name: string; description: string | null; workflow_id: string | null;
  webhook_reference: string | null; status: "active" | "disabled"; created_at: string;
  last_execution?: AutomationLog | null;
}
export interface AutomationInput {
  name: string; description?: string | null; workflow_id?: string | null;
  webhook_reference?: string | null; status?: "active" | "disabled";
}

export type ConnectionStatus = "connected" | "disconnected" | "pending" | "error";
export interface Integration {
  provider: string; name: string; description: string;
  connection_status: ConnectionStatus;
  metadata: { message?: string; checkedAt?: string; connectedAt?: string; email?: string; scopes?: string[] };
}

export interface ActivityLog {
  id: string; action: string; description: string | null; status: "success" | "error" | "pending"; created_at: string;
}

export interface NotificationItem {
  id: string; user_id: string; title: string; body: string | null; channel: string;
  delivery_status: string; read_at: string | null; metadata: Record<string, unknown>; created_at: string;
}

export type InboxStatus = "drafting" | "pending_approval" | "sending" | "sent" | "failed" | "dismissed" | "skipped";
export interface InboxItem {
  id: string; user_id: string; gmail_message_id: string; thread_id: string | null;
  sender_name: string | null; sender_email: string | null; subject: string | null; snippet: string | null;
  body_excerpt: string | null; received_at: string | null; suggested_reply: string | null;
  status: InboxStatus; error_message: string | null; created_at: string; updated_at: string;
}

export interface Settings {
  notifications: { reminders: boolean; reminderLeadHours: number; emailDigest: boolean };
  voice: { autoSpeak: boolean; language: string; rate: number };
  automation: { notifyOnFailure: boolean };
  followUp: { enabled: boolean; defaultDelayDays: number };
}
export interface Profile { id: string; full_name: string | null; email: string | null; settings: Settings }

export interface Dashboard {
  tasks: { total: number; pending: number; in_progress: number; completed: number };
  activeAutomations: number;
  reminders: Task[];
  recentActivity: ActivityLog[];
  integrations: { provider: string; name: string; connection_status: ConnectionStatus }[];
  ai: { provider: string; model: string; configured: boolean; providers?: Record<string, { configured: boolean; model: string }> };
  missedReminders?: number;
  unreadNotifications?: number;
  recentCalls?: number;
  agents?: { name: string; responsibility: string; provider: string; status: string }[];
  n8nConfigured: boolean;
}

export interface Health {
  status: string; uptime: number;
  configured: { supabase: boolean; groq: boolean; n8n: boolean; n8nCallback: boolean };
}
