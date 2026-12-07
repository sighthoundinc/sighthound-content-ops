-- Additive only. Safe to re-run.
create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  href text not null,
  created_at timestamptz not null default now()
);
create index if not exists user_notifications_user_idx
  on public.user_notifications (user_id, created_at desc);
alter table public.user_notifications enable row level security;
-- People read only their own; only the service role writes.
drop policy if exists "read own notifications" on public.user_notifications;
create policy "read own notifications" on public.user_notifications
  for select using (auth.uid() = user_id);

alter table public.slack_items add column if not exists mute_changed_by uuid
  references public.profiles (id) on delete set null;
alter table public.slack_items add column if not exists mute_changed_at timestamptz;

-- Same lock as 20261207130000, for a table created after it ran.
drop policy if exists "Deactivated users have no access" on public.user_notifications;
create policy "Deactivated users have no access" on public.user_notifications
  as restrictive for all to authenticated
  using (not public.is_deactivated()) with check (not public.is_deactivated());
