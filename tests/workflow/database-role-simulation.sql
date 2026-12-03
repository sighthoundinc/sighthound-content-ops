-- Role simulation for the live database. Paste into the Supabase SQL editor.
-- Creates one throwaway user per role, acts as each of them through the blog,
-- idea and social post workflows, and reports what was allowed or blocked.
-- It ALWAYS ends with an error on purpose: that error carries the report and
-- rolls back everything, so no user or content is left behind.
-- Expect: "ROLETEST 65 checks, 0 unexpected".
drop table if exists rt_results;
create temp table rt_results (n serial, label text, expect text, result text);
create or replace function pg_temp.t(p_label text, p_uid uuid, p_expect text, p_sql text) returns void
language plpgsql as $f$
declare n int; res text;
begin
 perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
 perform set_config('request.jwt.claim.sub', p_uid::text, true);
 perform set_config('request.jwt.claim.role', 'authenticated', true);
 set local role authenticated;
 begin
  execute p_sql;
  get diagnostics n = row_count;
  res := case when n > 0 then 'ALLOWED' else 'BLOCKED' end;
 exception when others then
  res := 'BLOCKED';
  if p_expect = 'ALLOWED' then res := 'BLOCKED: ' || left(sqlerrm, 70); end if;
 end;
 reset role;
 insert into rt_results (label, expect, result) values (p_label, p_expect, res);
end $f$;
do $do$
declare
 a uuid := gen_random_uuid(); w uuid := gen_random_uuid(); w2 uuid := gen_random_uuid();
 p uuid := gen_random_uuid(); e uuid := gen_random_uuid(); v uuid := gen_random_uuid();
 b uuid := gen_random_uuid(); s uuid := gen_random_uuid(); i uuid := gen_random_uuid();
 r record; outp text; fails int; cnt int;
 bi text := 'insert into blogs (title, site, created_by, writer_id, google_doc_url, scheduled_publish_date) values (''ZZ role test x'', ''sighthound.com'', %L, %L, ''https://docs.google.com/document/d/zz'', current_date + 7)';
 bu text := 'update blogs set %s where id = %L';
 su text := 'update social_posts set %s where id = %L';
 si text := 'insert into social_posts (title, created_by, worker_user_id, reviewer_user_id, status) values (''ZZ role test post x'', %L, %L, %L, ''draft'')';
 li text := 'insert into social_post_links (social_post_id, platform, url, created_by) values (%L, ''linkedin'', ''https://www.linkedin.com/posts/zz-role-test'', %L)';
 ii text := 'insert into blog_ideas (title, site, created_by) values (''ZZ role test idea x'', ''sighthound.com'', %L)';
begin
 perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
 perform set_config('request.jwt.claim.role', 'service_role', true);
 insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
 select x.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  'zz-roletest-' || x.r || '-' || left(x.id::text, 6) || '@sighthound.com',
  jsonb_build_object('full_name', 'ZZ Test ' || x.r, 'role', x.role), '{}'::jsonb, now(), now()
 from (values (a,'admin','admin'), (w,'writer','writer'), (w2,'writer2','writer'), (p,'publisher','publisher'), (e,'editor','editor'), (v,'viewer','viewer')) as x(id, r, role);
 select count(*) into cnt from profiles where id in (a, w, w2, p, e, v);
 if cnt <> 6 then raise exception 'SETUP FAILED: only % test profiles were created', cnt; end if;

 -- blogs
 perform pg_temp.t('Publisher creates a blog', p, 'BLOCKED', format(bi, p, p));
 perform pg_temp.t('Editor creates a blog', e, 'BLOCKED', format(bi, e, e));
 perform pg_temp.t('Viewer creates a blog', v, 'BLOCKED', format(bi, v, v));
 perform pg_temp.t('Writer creates a blog', w, 'ALLOWED', 'insert into blogs (id, title, site, created_by, writer_id, google_doc_url, scheduled_publish_date) values (' || quote_literal(b) || ', ''ZZ role test blog'', ''sighthound.com'', ' || quote_literal(w) || ', ' || quote_literal(w) || ', ''https://docs.google.com/document/d/zz'', current_date + 7)');
 perform pg_temp.t('Another writer starts this writer''s blog', w2, 'BLOCKED', format(bu, 'writer_status = ''in_progress''', b));
 perform pg_temp.t('Assigned writer starts writing', w, 'ALLOWED', format(bu, 'writer_status = ''in_progress''', b));
 perform pg_temp.t('Assigned writer sends draft for review', w, 'ALLOWED', format(bu, 'writer_status = ''pending_review''', b));
 perform pg_temp.t('Writer approves own draft', w, 'BLOCKED', format(bu, 'writer_status = ''completed''', b));
 perform pg_temp.t('Another writer approves the draft', w2, 'BLOCKED', format(bu, 'writer_status = ''completed''', b));
 perform pg_temp.t('Publisher approves the draft', p, 'BLOCKED', format(bu, 'writer_status = ''completed''', b));
 perform pg_temp.t('Viewer approves the draft', v, 'BLOCKED', format(bu, 'writer_status = ''completed''', b));
 perform pg_temp.t('Editor sends the draft back', e, 'ALLOWED', format(bu, 'writer_status = ''needs_revision''', b));
 perform pg_temp.t('Writer resumes after revision', w, 'ALLOWED', format(bu, 'writer_status = ''in_progress''', b));
 perform pg_temp.t('Writer resubmits', w, 'ALLOWED', format(bu, 'writer_status = ''pending_review''', b));
 perform pg_temp.t('Editor approves the draft', e, 'ALLOWED', format(bu, 'writer_status = ''completed''', b));
 perform pg_temp.t('Writer assigns a publisher', w, 'BLOCKED', format(bu, 'publisher_id = ' || quote_literal(p), b));
 perform pg_temp.t('Admin assigns a publisher', a, 'ALLOWED', format(bu, 'publisher_id = ' || quote_literal(p), b));
 perform pg_temp.t('Writer starts publishing', w, 'BLOCKED', format(bu, 'publisher_status = ''in_progress''', b));
 perform pg_temp.t('Assigned publisher starts publishing', p, 'ALLOWED', format(bu, 'publisher_status = ''in_progress''', b));
 perform pg_temp.t('Publisher sends publishing for review', p, 'ALLOWED', format(bu, 'publisher_status = ''pending_review''', b));
 perform pg_temp.t('Publisher approves own publishing', p, 'BLOCKED', format(bu, 'publisher_status = ''publisher_approved''', b));
 perform pg_temp.t('Writer approves publishing', w, 'BLOCKED', format(bu, 'publisher_status = ''publisher_approved''', b));
 perform pg_temp.t('Editor approves publishing', e, 'ALLOWED', format(bu, 'publisher_status = ''publisher_approved''', b));
 perform pg_temp.t('Editor marks the blog published', e, 'BLOCKED', format(bu, 'publisher_status = ''completed''', b));
 perform pg_temp.t('Viewer edits the blog title', v, 'BLOCKED', format(bu, 'title = ''ZZ changed by viewer''', b));
 perform pg_temp.t('Publisher marks the blog published', p, 'ALLOWED', format(bu, 'publisher_status = ''completed'', live_url = ''https://www.sighthound.com/blog/zz-role-test''', b));
 perform pg_temp.t('Writer comments on the blog', w, 'ALLOWED', 'insert into blog_comments (blog_id, created_by, user_id, comment) values (' || quote_literal(b) || ', ' || quote_literal(w) || ', ' || quote_literal(w) || ', ''zz'')');
 perform pg_temp.t('Viewer comments on the blog', v, 'BLOCKED', 'insert into blog_comments (blog_id, created_by, user_id, comment) values (' || quote_literal(b) || ', ' || quote_literal(v) || ', ' || quote_literal(v) || ', ''zz'')');
 perform pg_temp.t('Writer deletes the blog they created', w, 'BLOCKED', 'delete from blogs where id = ' || quote_literal(b));
 perform pg_temp.t('Admin steps in on any stage', a, 'ALLOWED', format(bu, 'title = ''ZZ role test blog edited by admin''', b));

 -- ideas
 perform pg_temp.t('Publisher creates an idea', p, 'BLOCKED', format(ii, p));
 perform pg_temp.t('Viewer creates an idea', v, 'BLOCKED', format(ii, v));
 perform pg_temp.t('Editor creates an idea', e, 'ALLOWED', format(ii, e));
 perform pg_temp.t('Writer creates an idea', w, 'ALLOWED', 'insert into blog_ideas (id, title, site, created_by) values (' || quote_literal(i) || ', ''ZZ role test idea'', ''sighthound.com'', ' || quote_literal(w) || ')');
 perform pg_temp.t('Another writer edits that idea', w2, 'BLOCKED', 'update blog_ideas set title = ''ZZ x'' where id = ' || quote_literal(i));
 perform pg_temp.t('Writer edits own idea', w, 'ALLOWED', 'update blog_ideas set title = ''ZZ role test idea 2'' where id = ' || quote_literal(i));
 perform pg_temp.t('Writer deletes own idea', w, 'BLOCKED', 'delete from blog_ideas where id = ' || quote_literal(i));
 perform pg_temp.t('Admin deletes the idea', a, 'ALLOWED', 'delete from blog_ideas where id = ' || quote_literal(i));

 -- social posts
 perform pg_temp.t('Editor creates a social post', e, 'BLOCKED', format(si, e, e, e));
 perform pg_temp.t('Publisher creates a social post', p, 'BLOCKED', format(si, p, p, e));
 perform pg_temp.t('Viewer creates a social post', v, 'BLOCKED', format(si, v, v, e));
 perform pg_temp.t('Writer inserts a social post directly, bypassing the app', w, 'BLOCKED', 'insert into social_posts (id, title, created_by, worker_user_id, reviewer_user_id, status) values (' || quote_literal(s) || ', ''ZZ role test post'', ' || quote_literal(w) || ', ' || quote_literal(w) || ', ' || quote_literal(e) || ', ''draft'')');
 -- Posts are created through the API (service role), so set this one up the same way.
 perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
 perform set_config('request.jwt.claim.role', 'service_role', true);
 insert into social_posts (id, title, created_by, worker_user_id, reviewer_user_id, status) values (s, 'ZZ role test post', w, w, e, 'draft') on conflict (id) do nothing;
 perform pg_temp.t('Uninvolved writer edits the brief', w2, 'BLOCKED', format(su, 'caption = ''zz''', s));
 perform pg_temp.t('Viewer edits the brief', v, 'BLOCKED', format(su, 'caption = ''zz''', s));
 perform pg_temp.t('Assigned worker fills in the brief', w, 'ALLOWED', format(su, 'product = ''redactor'', type = ''image'', canva_url = ''https://www.canva.com/design/zz'', caption = ''zz caption'', platforms = ''{linkedin}'', scheduled_date = current_date + 7', s));
 perform pg_temp.t('Worker changes the reviewer', w, 'BLOCKED', format(su, 'reviewer_user_id = ' || quote_literal(w2), s));
 perform pg_temp.t('Reviewer submits the draft on the worker''s behalf', e, 'BLOCKED', format(su, 'status = ''in_review''', s));
 perform pg_temp.t('Worker sends the post for review', w, 'ALLOWED', format(su, 'status = ''in_review''', s));
 perform pg_temp.t('Worker approves own post', w, 'BLOCKED', format(su, 'status = ''creative_approved''', s));
 perform pg_temp.t('Reviewer requests changes', e, 'ALLOWED', format(su, 'status = ''changes_requested''', s));
 perform pg_temp.t('Worker resubmits', w, 'ALLOWED', format(su, 'status = ''in_review''', s));
 perform pg_temp.t('Reviewer approves the creative', e, 'ALLOWED', format(su, 'status = ''creative_approved''', s));
 perform pg_temp.t('Worker moves it to ready to publish', w, 'BLOCKED', format(su, 'status = ''ready_to_publish''', s));
 perform pg_temp.t('Reviewer moves it to ready to publish', e, 'ALLOWED', format(su, 'status = ''ready_to_publish''', s));
 perform pg_temp.t('Worker edits the caption after approval', w, 'BLOCKED', format(su, 'caption = ''zz changed''', s));
 perform pg_temp.t('Worker marks it posted, awaiting link', w, 'ALLOWED', format(su, 'status = ''awaiting_live_link''', s));
 perform pg_temp.t('Worker marks published with no live link', w, 'BLOCKED', format(su, 'status = ''published''', s));
 perform pg_temp.t('Viewer adds a live link', v, 'BLOCKED', format(li, s, v));
 perform pg_temp.t('Uninvolved writer adds a live link', w2, 'BLOCKED', format(li, s, w2));
 perform pg_temp.t('Worker adds a live link', w, 'ALLOWED', format(li, s, w));
 perform pg_temp.t('Worker marks published', w, 'ALLOWED', format(su, 'status = ''published''', s));
 perform pg_temp.t('Creator deletes the published post', w, 'BLOCKED', 'delete from social_posts where id = ' || quote_literal(s));
 perform pg_temp.t('Editor comments on the post', e, 'ALLOWED', 'insert into social_post_comments (social_post_id, comment, user_id, created_by) values (' || quote_literal(s) || ', ''zz'', ' || quote_literal(e) || ', ' || quote_literal(e) || ')');
 perform pg_temp.t('Viewer comments on the post', v, 'BLOCKED', 'insert into social_post_comments (social_post_id, comment, user_id, created_by) values (' || quote_literal(s) || ', ''zz'', ' || quote_literal(v) || ', ' || quote_literal(v) || ')');
 perform pg_temp.t('Viewer reads blogs and posts', v, 'ALLOWED', 'select 1 from blogs b, social_posts sp where b.id = ' || quote_literal(b) || ' and sp.id = ' || quote_literal(s));

 select count(*) filter (where left(result, 7) <> left(expect, 7)) into fails from rt_results;
 select string_agg(case when left(result, 7) = left(expect, 7) then 'ok   ' else 'FAIL ' end || n || ' ' || label || ' -> ' || result, E'\n' order by n) into outp from rt_results;
 raise exception E'ROLETEST % checks, % unexpected. Everything rolled back.\n%', (select count(*) from rt_results), fails, outp;
end $do$;
