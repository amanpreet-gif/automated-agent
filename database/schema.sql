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

create table if not exists public.inbox_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  gmail_message_id text not null,
  thread_id text,
  sender_name text,
  sender_email text,
  subject text,
  snippet text,
  body_excerpt text check (body_excerpt is null or char_length(body_excerpt) <= 4000),
  received_at timestamptz,
  suggested_reply text,
  status text not null default 'drafting'
    check (status in ('drafting','pending_approval','sending','sent','failed','dismissed','skipped')),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, gmail_message_id)
);

create index if not exists inbox_items_user_status_created_idx
  on public.inbox_items (user_id, status, created_at desc);

create trigger inbox_items_updated_at before update on public.inbox_items
  for each row execute function public.set_updated_at();

alter table public.inbox_items enable row level security;

create policy "inbox: read own" on public.inbox_items
  for select using (user_id = auth.uid());

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'inbox_items'
     ) then
    alter publication supabase_realtime add table public.inbox_items;
  end if;
end
$$;
