-- PostgREST retries a transaction that fails with SQLSTATE 40001, and a stale
-- version can never succeed, so one stale request looped forever (high CPU).
-- Swap the conflict code for a custom one that is not retried.
do $$
declare
  fn regprocedure := 'public.apply_social_post_transition(uuid,public.social_post_status,timestamptz,public.social_post_status,uuid,text,jsonb)'::regprocedure;
  def text := pg_get_functiondef(fn);
begin
  if def like '%errcode=''P0409''%' then return; end if;
  if def not like '%errcode=''40001''%' then
    raise exception 'apply_social_post_transition: conflict errcode not found';
  end if;
  execute replace(def, 'errcode=''40001''', 'errcode=''P0409''');
end;
$$;
notify pgrst, 'reload schema';
