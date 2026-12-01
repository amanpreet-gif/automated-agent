-- Keep scheduled n8n retries idempotent without creating a parallel notification table.
alter table public.notifications
  add column if not exists idempotency_key text;

create unique index if not exists notifications_user_idempotency_key_idx
  on public.notifications (user_id, idempotency_key);
