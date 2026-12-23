-- Plan on ideas: an optional planned date and planned writer, carried to the
-- blog when the idea is converted. Additive only.
-- Who may set them is already covered: RLS plus blog_ideas_conversion_only
-- (20261209120000) allow edits by the idea's creator or an admin only.

alter table public.blog_ideas
  add column if not exists planned_date date,
  add column if not exists planned_writer_id uuid references public.profiles (id) on delete set null;

create index if not exists blog_ideas_planned_date_idx
  on public.blog_ideas (planned_date) where planned_date is not null;

notify pgrst, 'reload schema';

-- Rollback:
--   drop index if exists public.blog_ideas_planned_date_idx;
--   alter table public.blog_ideas drop column if exists planned_date, drop column if exists planned_writer_id;
