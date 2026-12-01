-- 004_operational_rls.sql
alter table public.subtasks enable row level security;
alter table public.reminders enable row level security;
alter table public.notifications enable row level security;
alter table public.agent_executions enable row level security;
alter table public.call_history enable row level security;
alter table public.approval_records enable row level security;

create policy "subtasks: own" on public.subtasks for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "reminders: own" on public.reminders for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "notifications: own" on public.notifications for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "agent executions: own" on public.agent_executions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "call history: own" on public.call_history for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "approval records: own" on public.approval_records for all using (user_id = auth.uid()) with check (user_id = auth.uid());
