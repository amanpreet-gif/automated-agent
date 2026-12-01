-- Atomically consume approvals before sensitive n8n actions to prevent replay.
alter table public.approval_records
  add column if not exists consumed_at timestamptz;

create index if not exists approval_records_pending_idx
  on public.approval_records (user_id, id)
  where decision = 'approved' and consumed_at is null;
