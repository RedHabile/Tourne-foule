alter table public.tournifoule_account_records
  add column if not exists score_version integer not null default 1
  check (score_version in (1, 2));

create or replace function public.tournifoule_account_submit(
  p_user_id uuid, p_player_name text, p_mode text, p_score bigint, p_time_ms bigint default null
)
returns boolean language plpgsql security invoker set search_path = ''
as $$
begin
  if p_user_id is null or p_player_name is null
    or char_length(p_player_name) not between 2 and 20
    or p_mode not in ('express','classic','marathon')
    or p_score < 0
    or (p_time_ms is not null and p_time_ms <= 0) then
    raise exception 'invalid_record';
  end if;

  insert into public.tournifoule_account_records(
    user_id, player_name, mode, best_score, best_time_ms,
    score_achieved_at, time_achieved_at, updated_at, score_version
  )
  values(
    p_user_id, p_player_name, p_mode, p_score, p_time_ms,
    now(), case when p_time_ms is null then null else now() end, now(), 2
  )
  on conflict(user_id, mode) do update set
    player_name = excluded.player_name,
    best_score = case
      when public.tournifoule_account_records.score_version < 2 then excluded.best_score
      else greatest(public.tournifoule_account_records.best_score, excluded.best_score)
    end,
    score_version = 2,
    score_achieved_at = case
      when public.tournifoule_account_records.score_version < 2
        or excluded.best_score > public.tournifoule_account_records.best_score
      then now()
      else public.tournifoule_account_records.score_achieved_at
    end,
    best_time_ms = case
      when excluded.best_time_ms is null then public.tournifoule_account_records.best_time_ms
      when public.tournifoule_account_records.best_time_ms is null
        or excluded.best_time_ms < public.tournifoule_account_records.best_time_ms
      then excluded.best_time_ms
      else public.tournifoule_account_records.best_time_ms
    end,
    time_achieved_at = case
      when excluded.best_time_ms is not null and (
        public.tournifoule_account_records.best_time_ms is null
        or excluded.best_time_ms < public.tournifoule_account_records.best_time_ms
      ) then now()
      else public.tournifoule_account_records.time_achieved_at
    end,
    updated_at = now();

  return true;
end;
$$;