import type {
  ActivityLog, Automation, AutomationInput, AutomationLog, Conversation, Dashboard, Health, Integration,
  InboxItem, Message, NotificationItem, Profile, Settings, Task, TaskInput, TaskStatus,
} from "../types";
import { api } from "./api";

export const getHealth = () => api<Health>("/health", { auth: false });
export const getDashboard = () => api<Dashboard>("/dashboard");

// Tasks
export const listTasks = (status?: TaskStatus) => api<Task[]>(`/tasks${status ? `?status=${status}` : ""}`);
export const createTask = (input: TaskInput) => api<Task>("/tasks", { method: "POST", body: input });
export const updateTask = (id: string, patch: Partial<TaskInput>) => api<Task>(`/tasks/${id}`, { method: "PATCH", body: patch });
export const deleteTask = (id: string) => api<{ deleted: boolean }>(`/tasks/${id}`, { method: "DELETE" });

// AI chat
export const sendChat = (message: string, conversationId?: string) =>
  api<{ conversationId: string; userMessage: Message; assistantMessage: Message }>("/ai/chat", {
    method: "POST",
    body: { message, conversationId, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
  });
export const listConversations = () => api<Conversation[]>("/ai/conversations");
export const getConversation = (id: string) => api<{ conversation: Conversation; messages: Message[] }>(`/ai/conversations/${id}`);
export const approveAction = (messageId: string) =>
  api<{ message: Message; resultMessage: Message }>(`/ai/actions/${messageId}/approve`, { method: "POST" });
export const rejectAction = (messageId: string) => api<Message>(`/ai/actions/${messageId}/reject`, { method: "POST" });

// Smart Inbox
export const listInbox = () => api<InboxItem[]>("/inbox");
export const pollInbox = () => api<{
  newCount?: number;
  pendingCount?: number;
  skipped?: string;
  processing?: boolean;
  executionId?: string;
}>("/inbox/poll", { method: "POST" });
export const approveInboxItem = (id: string, reply?: string) =>
  api<InboxItem>(`/inbox/${id}/approve`, { method: "POST", body: reply === undefined ? {} : { reply } });
export const dismissInboxItem = (id: string) => api<InboxItem>(`/inbox/${id}/dismiss`, { method: "POST" });

// Notifications
export const listNotifications = () => api<NotificationItem[]>("/notifications");
export const markNotificationRead = (id: string) =>
  api<NotificationItem>(`/notifications/${id}/read`, { method: "POST" });

// Automations
export const listAutomations = () => api<Automation[]>("/automations");
export const createAutomation = (input: AutomationInput) => api<Automation>("/automations", { method: "POST", body: input });
export const updateAutomation = (id: string, patch: Partial<AutomationInput>) => api<Automation>(`/automations/${id}`, { method: "PATCH", body: patch });
export const executeAutomation = (id: string, input: Record<string, unknown> = {}) =>
  api<AutomationLog>(`/automations/${id}/execute`, { method: "POST", body: { input } });
export const listAutomationLogs = (id: string) => api<AutomationLog[]>(`/automations/${id}/logs`);

// Integrations
export const listIntegrations = () => api<Integration[]>("/integrations");
export const connectIntegration = (provider: string, browserSupport?: boolean) =>
  api<Integration>(`/integrations/${provider}/connect`, { method: "POST", body: { browserSupport } });
export const disconnectIntegration = (provider: string) => api<Integration>(`/integrations/${provider}/disconnect`, { method: "POST" });

// Activity, profile, voice
export const listActivity = (status?: string) => api<ActivityLog[]>(`/activity${status ? `?status=${status}` : ""}`);
export const getProfile = () => api<Profile>("/users/me");
export const saveProfile = (patch: { full_name?: string; settings?: Settings }) => api<Profile>("/users/me", { method: "PATCH", body: patch });
export const transcribeAudio = (blob: Blob) =>
  api<{ text: string }>("/voice/transcribe", { method: "POST", rawBody: blob, contentType: blob.type || "audio/webm" });
