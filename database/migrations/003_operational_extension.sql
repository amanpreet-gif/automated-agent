-- 003_operational_extension.sql
-- Persistent reminders, notifications, agent/call/audit records, and approvals.

create table if not exists public.subtasks (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  status text not null default 'pending' check (status in ('pending','completed')),
  created_at timestamptz not null default now()
);

create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  message text,
  remind_at timestamptz not null,
  timezone text not null default 'UTC',
  recurrence text,
  priority text not null default 'medium' check (priority in ('low','medium','high')),
  status text not null default 'pending' check (status in ('pending','snoozed','completed','missed','cancelled')),
  snoozed_until timestamptz,
  last_delivered_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists reminders_user_status_idx on public.reminders(user_id,status,remind_at);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text,
  channel text not null default 'in_app' check (channel in ('in_app','browser','email','sms','whatsapp')),
  delivery_status text not null default 'pending' check (delivery_status in ('pending','delivered','failed','dismissed')),
  read_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_created_idx on public.notifications(user_id,created_at desc);

create table if not exists public.agent_executions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  agent_name text not null,
  provider text not null,
  status text not null check (status in ('running','success','failed','fallback')),
  input_summary text,
  result_summary text,
  error_message text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.call_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  reminder_id uuid references public.reminders(id) on delete set null,
  provider text not null default 'twilio',
  provider_call_id text,
  to_number text,
  status text not null check (status in ('queued','ringing','in_progress','completed','busy','unanswered','failed','cancelled')),
  script text,
  consent_recorded boolean not null default false,
  retry_count integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.approval_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  message_id uuid references public.messages(id) on delete set null,
  action_type text not null,
  action_payload jsonb not null,
  decision text not null check (decision in ('approved','rejected','expired')),
  created_at timestamptz not null default now()
);

create trigger reminders_updated_at before update on public.reminders
  for each row execute function public.set_updated_at();
create trigger call_history_updated_at before update on public.call_history
  for each row execute function public.set_updated_at();
