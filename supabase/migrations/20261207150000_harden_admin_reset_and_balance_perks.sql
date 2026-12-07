create or replace function public.tournifoule_admin_reset_for_user()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_version bigint;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'service_role_only' using errcode = '42501';
  end if;

  delete from public.tournifoule_leaderboard;
  delete from public.tournifoule_account_records;
  update public.tournifoule_control
    set reset_version = reset_version + 1, updated_at = now()
    where id = 1
    returning reset_version into next_version;
  return coalesce(next_version, 0);
end;
$$;

revoke all on function public.tournifoule_admin_reset_for_user() from public, anon, authenticated;
grant execute on function public.tournifoule_admin_reset_for_user() to service_role;
