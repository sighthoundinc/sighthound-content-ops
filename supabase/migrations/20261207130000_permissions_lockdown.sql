-- Permission review 2026-12-07. Safe to re-run.

-- 1. These two SECURITY DEFINER functions were callable without signing in.
-- queue_notification_event is only called by audit_blog_changes (also definer).
revoke all on function public.queue_notification_event(uuid, text, uuid)
  from public, anon, authenticated;
grant execute on function public.queue_notification_event(uuid, text, uuid) to service_role;
revoke all on function public.search_blog_lookup(text, integer) from public, anon;
grant execute on function public.search_blog_lookup(text, integer) to authenticated, service_role;

-- 2. A deactivated account can read only its own profile and write nothing.
create or replace function public.is_deactivated()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  -- Also true for a signed-in token whose profile is gone.
  select auth.uid() is not null and not exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.is_active
  );
$$;
grant execute on function public.is_deactivated() to authenticated;

do $$
declare
  t text;
begin
  for t in
    select relname from pg_class
    where relnamespace = 'public'::regnamespace and relkind = 'r'
      and relrowsecurity and relname <> 'profiles'
  loop
    execute format('drop policy if exists "Deactivated users have no access" on public.%I', t);
    execute format(
      'create policy "Deactivated users have no access" on public.%I as restrictive for all to authenticated using (not public.is_deactivated()) with check (not public.is_deactivated())', t);
  end loop;
end
$$;

drop policy if exists "Deactivated users see only themselves" on public.profiles;
create policy "Deactivated users see only themselves" on public.profiles
  as restrictive for select to authenticated
  using (id = auth.uid() or not public.is_deactivated());
drop policy if exists "Deactivated users cannot update profiles" on public.profiles;
create policy "Deactivated users cannot update profiles" on public.profiles
  as restrictive for update to authenticated
  using (not public.is_deactivated()) with check (not public.is_deactivated());

-- search_blog_lookup skips row level security, so it needs its own check.
create or replace function public.search_blog_lookup(p_query text default '', p_limit integer default 8)
returns table (id uuid, title text, slug text, site public.blog_site)
language sql
security definer
set search_path = public
as $$
  with normalized as (
    select
      lower(trim(coalesce(p_query, ''))) as query,
      greatest(1, least(coalesce(p_limit, 8), 20)) as row_limit
  )
  select b.id, b.title, b.slug, b.site
  from public.blogs b
  cross join normalized n
  where b.is_archived = false
    and not public.is_deactivated()
    and (
      n.query = ''
      or lower(b.title) like '%' || n.query || '%'
      or lower(coalesce(b.slug, '')) like '%' || n.query || '%'
    )
  order by
    case
      when lower(b.title) = n.query then 0
      when lower(coalesce(b.slug, '')) = n.query then 1
      when lower(b.title) like n.query || '%' then 2
      when lower(coalesce(b.slug, '')) like n.query || '%' then 3
      else 4
    end,
    b.updated_at desc
  limit (select row_limit from normalized);
$$;

-- 5a. Dead policies (they check permission keys that do not exist, so they never
-- allowed anything) and exact duplicates.
drop policy if exists "Blogs insertable by authenticated users" on public.blogs;
drop policy if exists "Social posts insertable by authenticated users" on public.social_posts;
drop policy if exists "Comments deletable by creator or admin" on public.blog_comments;
drop policy if exists "Ideas insertable by authenticated users" on public.blog_ideas;
drop policy if exists "Ideas updatable by creator or admin" on public.blog_ideas;
drop policy if exists "Social posts updatable by creator/worker/reviewer/admin" on public.social_posts;

-- 5b. Activity history can no longer be written in someone else's name.
drop policy if exists "Activity history only as yourself" on public.social_post_activity_history;
create policy "Activity history only as yourself" on public.social_post_activity_history
  as restrictive for insert to authenticated
  with check (changed_by = auth.uid());

-- 5c. Admin checks that looked at the primary role only.
drop policy if exists "Users can view own access logs, admins can view all" on public.access_logs;
create policy "Users can view own access logs, admins can view all" on public.access_logs
  for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "Admins can view all notification preferences" on public.notification_preferences;
create policy "Admins can view all notification preferences" on public.notification_preferences
  for select using (public.is_admin());
drop policy if exists "Admins can view all integration statuses" on public.user_integrations;
create policy "Admins can view all integration statuses" on public.user_integrations
  for select using (public.is_admin());

notify pgrst, 'reload schema';

-- Rollback: drop the "Deactivated ..." and "Activity history only as yourself"
-- policies, then drop function public.is_deactivated() after restoring
-- search_blog_lookup from 20260313143000.
