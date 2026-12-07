-- Additive only. Safe to re-run.
alter table public.app_settings add column if not exists slack_settings jsonb;

-- Per-item Slack thread and mute. Kept off blogs/social_posts so writing it
-- never touches updated_at or the workflow triggers.
create table if not exists public.slack_items (
  content_id uuid primary key,
  thread_ts text,
  muted boolean not null default false
);
-- No policies: only the service role (API routes) reads or writes it.
alter table public.slack_items enable row level security;
