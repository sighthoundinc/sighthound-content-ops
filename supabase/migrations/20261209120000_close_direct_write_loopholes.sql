-- Loophole hunt 2026-12-09, no-brainer fixes. Additive and safe to re-run:
-- new triggers plus one replaced policy; no existing function is changed.
-- Each rule matches what the app already enforces; the database now agrees.
-- Admins and the service role (API routes) are unaffected.

-- 1. Blogs: claiming an EMPTY writer/publisher slot stays allowed, but nobody
--    can take over a slot that already has someone in it.
create or replace function public.enforce_blog_no_takeover()
returns trigger
language plpgsql
as $$
begin
  if auth.role() = 'service_role' then
    return new;
  end if;
  if new.writer_id is distinct from old.writer_id
    and old.writer_id is not null
    and not public.has_permission('change_writer_assignment') then
    raise exception 'Only someone with writer reassignment rights can replace the writer.';
  end if;
  if new.publisher_id is distinct from old.publisher_id
    and old.publisher_id is not null
    and not public.has_permission('change_publisher_assignment') then
    raise exception 'Only someone with publisher reassignment rights can replace the publisher.';
  end if;
  return new;
end;
$$;
drop trigger if exists blogs_enforce_no_takeover on public.blogs;
create trigger blogs_enforce_no_takeover
before update on public.blogs
for each row execute function public.enforce_blog_no_takeover();

-- 2. Social posts: once published, only an admin can change the brief or the
--    live links (the screen already locks them).
create or replace function public.enforce_social_published_lock()
returns trigger
language plpgsql
as $$
begin
  if auth.role() = 'service_role' or public.is_admin() then
    return new;
  end if;
  if old.status = 'published'::public.social_post_status and (
    new.title is distinct from old.title
    or new.product is distinct from old.product
    or new.type is distinct from old.type
    or new.canva_url is distinct from old.canva_url
    or new.canva_page is distinct from old.canva_page
    or new.caption is distinct from old.caption
    or new.platforms is distinct from old.platforms
    or new.scheduled_date is distinct from old.scheduled_date
    or new.associated_blog_id is distinct from old.associated_blog_id
  ) then
    raise exception 'Published posts are locked. Ask an admin to change them.';
  end if;
  return new;
end;
$$;
drop trigger if exists social_posts_published_lock on public.social_posts;
create trigger social_posts_published_lock
before update on public.social_posts
for each row execute function public.enforce_social_published_lock();

create or replace function public.enforce_social_link_published_lock()
returns trigger
language plpgsql
as $$
declare
  post_status public.social_post_status;
begin
  if auth.role() = 'service_role' or public.is_admin() then
    return coalesce(new, old);
  end if;
  select status into post_status from public.social_posts
  where id = coalesce(new.social_post_id, old.social_post_id);
  if post_status = 'published'::public.social_post_status then
    raise exception 'Published posts are locked. Ask an admin to change their links.';
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists social_post_links_published_lock on public.social_post_links;
create trigger social_post_links_published_lock
before insert or update or delete on public.social_post_links
for each row execute function public.enforce_social_link_published_lock();

-- 3. Social posts: deleting is admin-only, as in the API (published stay protected).
drop policy if exists "Social posts deletable by creator or admin" on public.social_posts;
drop policy if exists "Social posts deletable by admin" on public.social_posts;
create policy "Social posts deletable by admin" on public.social_posts
  for delete to authenticated
  using (public.is_admin() and status <> 'published'::public.social_post_status);

-- 4. Ideas: someone converting another person's idea may change only the
--    converted fields, not rewrite it.
create or replace function public.enforce_idea_conversion_only()
returns trigger
language plpgsql
as $$
begin
  if auth.role() = 'service_role'
    or public.is_admin()
    or old.created_by = auth.uid() then
    return new;
  end if;
  if (to_jsonb(new) - 'is_converted' - 'converted_blog_id' - 'updated_at')
     is distinct from
     (to_jsonb(old) - 'is_converted' - 'converted_blog_id' - 'updated_at') then
    raise exception 'You can only mark someone else''s idea as converted, not edit it.';
  end if;
  return new;
end;
$$;
drop trigger if exists blog_ideas_conversion_only on public.blog_ideas;
create trigger blog_ideas_conversion_only
before update on public.blog_ideas
for each row execute function public.enforce_idea_conversion_only();

notify pgrst, 'reload schema';

-- Rollback: drop the four triggers above (and their functions), then recreate
-- "Social posts deletable by creator or admin" from 20260326100000.
