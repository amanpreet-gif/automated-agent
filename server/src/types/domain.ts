export interface Task {
  id: string; user_id: string; title: string; description: string | null;
  priority: "low" | "medium" | "high"; status: "pending" | "in_progress" | "completed";
  due_date: string | null; created_at: string; updated_at: string;
}
export interface Conversation { id: string; user_id: string; title: string; created_at: string; updated_at: string }
export interface Message {
  id: string; conversation_id: string; role: "user" | "assistant" | "system";
  content: string; metadata: Record<string, unknown>; created_at: string;
}
export interface Automation {
  id: string; user_id: string; name: string; description: string | null;
  workflow_id: string | null; webhook_reference: string | null;
  status: "active" | "disabled"; created_at: string;
}
export interface AutomationLog {
  id: string; automation_id: string; execution_status: "running" | "success" | "failed";
  execution_result: unknown; error_message: string | null; executed_at: string;
}
export interface IntegrationRow {
  id: string; user_id: string; provider: string;
  connection_status: "connected" | "disconnected" | "pending" | "error";
  metadata: Record<string, unknown>; created_at: string;
}
