-- Sign-up data is supplied by the caller, so it must never choose a role.
--    Every new account starts as read-only "viewer". The admin "create user"
--    and blog import routes set the real role with the service role afterwards.
create or replace function public.handle_new_auth_user_safe()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  resolved_name text;
begin
  resolved_name := coalesce(
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    split_part(coalesce(new.email, ''), '@', 1),
    'User'
  );

  begin
    insert into public.profiles (
      id,
      email,
      full_name,
      display_name,
      role,
      user_roles,
      is_active
    )
    values (
      new.id,
      coalesce(new.email, ''),
      resolved_name,
      resolved_name,
      'viewer'::public.app_role,
      array['viewer']::public.app_role[],
      true
    )
    on conflict (id) do update
    set
      email = excluded.email,
      full_name = excluded.full_name,
      display_name = excluded.display_name,
      role = excluded.role,
      user_roles = excluded.user_roles,
      is_active = true,
      updated_at = timezone('utc', now());
  exception
    when others then
      raise warning 'handle_new_auth_user_safe profile sync failed for %: %', new.id, sqlerrm;
  end;

  begin
    if to_regclass('public.notification_preferences') is not null then
      insert into public.notification_preferences (user_id)
      values (new.id)
      on conflict (user_id) do nothing;
    end if;
  exception
    when others then
      raise warning 'handle_new_auth_user_safe notification preference sync failed for %: %', new.id, sqlerrm;
  end;

  return new;
end;
$$;

-- Rollback: re-run the function block of 20260325201000.
