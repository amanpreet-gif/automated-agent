-- 002_rls.sql — Row Level Security: users can only touch their own rows.

alter table public.profiles        enable row level security;
alter table public.tasks           enable row level security;
alter table public.conversations   enable row level security;
alter table public.messages        enable row level security;
alter table public.automations     enable row level security;
alter table public.automation_logs enable row level security;
alter table public.integrations    enable row level security;
alter table public.activity_logs   enable row level security;

create policy "profiles: read own"   on public.profiles for select using (id = auth.uid());
create policy "profiles: update own" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy "tasks: own" on public.tasks for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "conversations: own" on public.conversations for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "messages: via own conversation" on public.messages for all
  using (exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = auth.uid()))
  with check (exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = auth.uid()));

create policy "automations: own" on public.automations for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "automation_logs: via own automation" on public.automation_logs for all
  using (exists (select 1 from public.automations a where a.id = automation_id and a.user_id = auth.uid()))
  with check (exists (select 1 from public.automations a where a.id = automation_id and a.user_id = auth.uid()));

create policy "integrations: own" on public.integrations for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- activity log is append-only for users
create policy "activity: read own"   on public.activity_logs for select using (user_id = auth.uid());
create policy "activity: insert own" on public.activity_logs for insert with check (user_id = auth.uid());
