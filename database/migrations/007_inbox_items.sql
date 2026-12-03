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
