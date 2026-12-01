-- 001_init.sql — core tables, indexes, triggers
-- Run in Supabase: SQL Editor → New query → paste → Run.

create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  email       text,
  settings    jsonb not null default '{}'::jsonb,   -- user preferences (see docs/schema.md)
  created_at  timestamptz not null default now()
);

create table public.tasks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 200),
  description text,
  priority    text not null default 'medium' check (priority in ('low','medium','high')),
  status      text not null default 'pending' check (status in ('pending','in_progress','completed')),
  due_date    timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index tasks_user_status_idx on public.tasks (user_id, status);
create index tasks_user_due_idx    on public.tasks (user_id, due_date);

create table public.conversations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  title       text not null default 'New conversation',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index conversations_user_updated_idx on public.conversations (user_id, updated_at desc);

create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  role            text not null check (role in ('user','assistant','system')),
  content         text not null,
  metadata        jsonb not null default '{}'::jsonb,  -- AI action proposal + its status
  created_at      timestamptz not null default now()
);
create index messages_conversation_idx on public.messages (conversation_id, created_at);

create table public.automations (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles(id) on delete cascade,
  name              text not null check (char_length(name) between 1 and 120),
  description       text,
  workflow_id       text,          -- n8n workflow id (informational)
  webhook_reference text,          -- n8n webhook PATH, e.g. "task-reminder" (never a full URL)
  status            text not null default 'active' check (status in ('active','disabled')),
  created_at        timestamptz not null default now()
);
create index automations_user_idx on public.automations (user_id);

create table public.automation_logs (
  id               uuid primary key default gen_random_uuid(),
  automation_id    uuid not null references public.automations(id) on delete cascade,
  execution_status text not null check (execution_status in ('running','success','failed')),
  execution_result jsonb,
  error_message    text,
  executed_at      timestamptz not null default now()
);
create index automation_logs_automation_idx on public.automation_logs (automation_id, executed_at desc);

create table public.integrations (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles(id) on delete cascade,
  provider          text not null,
  connection_status text not null default 'disconnected'
                    check (connection_status in ('connected','disconnected','pending','error')),
  metadata          jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now(),
  unique (user_id, provider)
);

create table public.activity_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  action      text not null,
  description text,
  status      text not null default 'success' check (status in ('success','error','pending')),
  created_at  timestamptz not null default now()
);
create index activity_logs_user_created_idx on public.activity_logs (user_id, created_at desc);

-- keep updated_at fresh
create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger tasks_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();
create trigger conversations_updated_at before update on public.conversations
  for each row execute function public.set_updated_at();

-- create a profile automatically when someone signs up
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
