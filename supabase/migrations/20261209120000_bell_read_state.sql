-- Additive only. Safe to re-run.
-- Read and cleared state for bell rows, so it follows the person across tabs
-- and devices. Written only by the service role (API route), like the rest.
alter table public.user_notifications add column if not exists read_at timestamptz;
alter table public.user_notifications add column if not exists cleared_at timestamptz;
