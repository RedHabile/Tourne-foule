alter table public.tournifoule_account_records
  alter column best_score type numeric using best_score::numeric;

drop function if exists public.tournifoule_account_submit(uuid, text, text, bigint, bigint);

create function public.tournifoule_account_submit(
  p_user_id uuid, p_player_name text, p_mode text, p_score numeric, p_time_ms bigint default null
)
returns boolean language plpgsql security invoker set search_path = ''
as $$
begin
  if p_user_id is null or p_player_name is null
    or char_length(p_player_name) not between 2 and 20
    or p_mode not in ('express','classic','marathon')
    or p_score is null or p_score < 0
    or (p_time_ms is not null and p_time_ms <= 0) then
    raise exception 'invalid_record';
  end if;

  insert into public.tournifoule_account_records(
    user_id, player_name, mode, best_score, best_time_ms,
    score_achieved_at, time_achieved_at, updated_at, score_version
  )
  values(p_user_id, p_player_name, p_mode, p_score, p_time_ms,
    now(), case when p_time_ms is null then null else now() end, now(), 2)
  on conflict(user_id, mode) do update set
    player_name = excluded.player_name,
    best_score = case
      when public.tournifoule_account_records.score_version < 2 then excluded.best_score
      else greatest(public.tournifoule_account_records.best_score, excluded.best_score)
    end,
    score_version = 2,
    best_time_ms = case
      when public.tournifoule_account_records.score_version < 2
        or excluded.best_score > public.tournifoule_account_records.best_score
        or (excluded.best_score = public.tournifoule_account_records.best_score
          and public.tournifoule_account_records.best_time_ms is null)
      then excluded.best_time_ms
      else public.tournifoule_account_records.best_time_ms
    end,
    score_achieved_at = case
      when public.tournifoule_account_records.score_version < 2
        or excluded.best_score > public.tournifoule_account_records.best_score
      then now()
      else public.tournifoule_account_records.score_achieved_at
    end,
    time_achieved_at = case
      when (public.tournifoule_account_records.score_version < 2
        or excluded.best_score > public.tournifoule_account_records.best_score
        or (excluded.best_score = public.tournifoule_account_records.best_score
          and public.tournifoule_account_records.best_time_ms is null))
        and excluded.best_time_ms is not null
      then now()
      else public.tournifoule_account_records.time_achieved_at
    end,
    updated_at = now();
  return true;
end;
$$;

revoke all on function public.tournifoule_account_submit(uuid, text, text, numeric, bigint) from public, anon, authenticated;
grant execute on function public.tournifoule_account_submit(uuid, text, text, numeric, bigint) to service_role;

create or replace function public.tournifoule_account_get_board(p_user_id uuid)
returns jsonb language plpgsql stable security invoker set search_path = ''
as $$
declare
  m text;
  score_boards jsonb := '{}'::jsonb;
  time_boards jsonb := '{}'::jsonb;
  score_data jsonb;
  time_data jsonb;
begin
  foreach m in array array['express','classic','marathon'] loop
    select jsonb_build_object(
      'entries', coalesce(jsonb_agg(jsonb_build_object(
        'id', r.user_id::text, 'name', r.player_name, 'score', r.best_score::text,
        'mode', r.mode, 'rank', r.rank
      ) order by r.rank), '[]'::jsonb),
      'own', (
        select jsonb_build_object(
          'id', x.user_id::text, 'name', x.player_name, 'score', x.best_score::text,
          'mode', x.mode, 'rank', x.rank
        )
        from (
          select user_id, player_name, best_score, mode,
            row_number() over(order by best_score desc, score_achieved_at asc, user_id) as rank
          from public.tournifoule_account_records where mode = m
        ) x where x.user_id = p_user_id
      ),
      'total', count(*)
    ) into score_data
    from (
      select user_id, player_name, best_score, mode,
        row_number() over(order by best_score desc, score_achieved_at asc, user_id) as rank
      from public.tournifoule_account_records where mode = m
    ) r;

    select jsonb_build_object(
      'entries', coalesce(jsonb_agg(jsonb_build_object(
        'id', r.user_id::text, 'name', r.player_name, 'timeMs', r.best_time_ms,
        'mode', r.mode, 'rank', r.rank
      ) order by r.rank), '[]'::jsonb),
      'own', (
        select jsonb_build_object(
          'id', x.user_id::text, 'name', x.player_name, 'timeMs', x.best_time_ms,
          'mode', x.mode, 'rank', x.rank
        )
        from (
          select user_id, player_name, best_time_ms, mode,
            row_number() over(order by best_time_ms asc, time_achieved_at asc, user_id) as rank
          from public.tournifoule_account_records where mode = m and best_time_ms is not null
        ) x where x.user_id = p_user_id
      ),
      'total', count(*)
    ) into time_data
    from (
      select user_id, player_name, best_time_ms, mode,
        row_number() over(order by best_time_ms asc, time_achieved_at asc, user_id) as rank
      from public.tournifoule_account_records where mode = m and best_time_ms is not null
    ) r;

    score_boards := score_boards || jsonb_build_object(m, score_data);
    time_boards := time_boards || jsonb_build_object(m, time_data);
  end loop;
  return jsonb_build_object('scores', score_boards, 'times', time_boards);
end;
$$;
