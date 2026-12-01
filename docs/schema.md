# Database schema

Source of truth: `database/migrations/001_init.sql` (tables) and `002_rls.sql` (policies).

| Table | Purpose | Notes |
|---|---|---|
| `profiles` | One row per auth user | Auto-created by trigger on `auth.users`. `settings` jsonb holds preferences. |
| `tasks` | User tasks | `priority` low/medium/high; `status` pending/in_progress/completed |
| `conversations` | Chat threads | |
| `messages` | Chat messages | `metadata` jsonb stores the AI's intent, plan and action proposal + `action_status` (proposed → executing → executed/failed, or rejected) |
| `automations` | Automation records | `webhook_reference` is an n8n webhook **path** only |
| `automation_logs` | One row per execution | status running/success/failed, JSON result, error |
| `integrations` | Connection state per provider | unique (user_id, provider) |
| `activity_logs` | Append-only audit trail | users can read and insert, never edit or delete |
| `subtasks` | Child task items | owned by user and linked to task |
| `reminders` | One-time and recurring reminder schedules | persisted for n8n execution; includes snooze/status |
| `notifications` | In-app, browser and outbound notification records | includes channel, delivery and read status |
| `agent_executions` | Agent/provider execution audit | supports provider and fallback history |
| `call_history` | Telephony attempts and provider status | requires n8n/Twilio credentials and consent |
| `approval_records` | Sensitive action approval decisions | linked to messages where applicable |

Deviations from the original brief (both needed, both small):
- `profiles.settings` (jsonb): stores the Settings page preferences without extra tables.
- `messages.metadata` (jsonb): stores action proposals so approvals survive page reloads.

## RLS summary
Every table has RLS on. Direct ownership tables use `user_id = auth.uid()`. `messages` and `automation_logs` check ownership through their parent (`conversations`, `automations`). The service-role key bypasses RLS and is used only by `/api/automations/callback`.
