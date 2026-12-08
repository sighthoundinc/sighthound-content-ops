-- Refresh content type: an update to a live article, linked to the original blog.
-- Publishing a refresh stamps last_updated_at on the original and never touches
-- its publish dates, URL or status.

alter table public.blogs
  add column if not exists kind text not null default 'new',
  add column if not exists refresh_of_blog_id uuid references public.blogs (id) on delete set null,
  add column if not exists last_updated_at timestamptz;

alter table public.blog_ideas
  add column if not exists kind text not null default 'new',
  add column if not exists refresh_of_blog_id uuid references public.blogs (id) on delete set null;

alter table public.blogs drop constraint if exists blogs_kind_valid;
alter table public.blogs add constraint blogs_kind_valid check (
  kind in ('new', 'refresh')
  and (kind = 'refresh' or refresh_of_blog_id is null)
  and (refresh_of_blog_id is null or refresh_of_blog_id <> id)
);

-- Ideas: a refresh may lose its link if the original is deleted (on delete set null).
alter table public.blog_ideas drop constraint if exists blog_ideas_kind_valid;
alter table public.blog_ideas add constraint blog_ideas_kind_valid check (
  kind in ('new', 'refresh') and (kind = 'refresh' or refresh_of_blog_id is null)
);

create index if not exists blogs_refresh_of_blog_id_idx
  on public.blogs (refresh_of_blog_id) where refresh_of_blog_id is not null;
create index if not exists blogs_kind_idx on public.blogs (kind);
create index if not exists blog_ideas_kind_idx on public.blog_ideas (kind);

create or replace function public.stamp_refreshed_original()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.kind = 'refresh'
     and new.refresh_of_blog_id is not null
     and new.overall_status = 'published'
     and (tg_op = 'INSERT' or old.overall_status is distinct from 'published') then
    update public.blogs
       set last_updated_at = coalesce(new.published_at, timezone('utc', now()))
     where id = new.refresh_of_blog_id;
  end if;
  return new;
end;
$$;

drop trigger if exists blogs_stamp_refreshed_original on public.blogs;
create trigger blogs_stamp_refreshed_original
after insert or update of overall_status on public.blogs
for each row execute function public.stamp_refreshed_original();

-- Backfill the interim convention: "Refresh: <title>" ideas with the live URL on line 1.
with candidates as (
  select i.id,
         rtrim(btrim(split_part(coalesce(i.description, ''), E'\n', 1)), '/') as url
    from public.blog_ideas i
   where i.title ilike 'Refresh:%'
     and i.kind = 'new'
),
matched as (
  select distinct on (c.id) c.id, b.id as blog_id
    from candidates c
    join public.blogs b
      on rtrim(b.live_url, '/') = c.url
   where c.url ~* '^https?://'
     and coalesce(b.kind, 'new') = 'new'
   order by c.id, b.created_at
)
update public.blog_ideas i
   set kind = 'refresh', refresh_of_blog_id = m.blog_id
  from matched m
 where i.id = m.id;

-- Blogs already converted from those ideas become refreshes too.
update public.blogs b
   set kind = 'refresh', refresh_of_blog_id = i.refresh_of_blog_id
  from public.blog_ideas i
 where i.converted_blog_id = b.id
   and i.kind = 'refresh'
   and b.kind = 'new'
   and b.id <> i.refresh_of_blog_id;

notify pgrst, 'reload schema';
