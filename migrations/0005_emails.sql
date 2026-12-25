-- Emails are saved in the same transaction as the step they are about, then
-- sent. A step that is undone sends nothing, and a failed send is tried again.
create table emails (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users (id) on delete cascade,
  to_address text not null,
  subject text not null,
  body text not null,
  -- Set for emails that must go out only once.
  once_key text unique,
  -- "saved" means the test provider kept it instead of sending it.
  status text not null default 'queued' check (status in ('queued', 'sent', 'saved', 'failed')),
  attempts integer not null default 0,
  next_try_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default clock_timestamp(),
  done_at timestamptz
);
create index emails_queue_idx on emails (next_try_at) where status = 'queued';
create index emails_created_idx on emails (created_at desc);
