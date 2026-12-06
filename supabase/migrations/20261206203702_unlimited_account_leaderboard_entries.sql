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
      'entries',
      coalesce(
        jsonb_agg(jsonb_build_object(
          'id', r.user_id::text, 'name', r.player_name, 'score', r.best_score,
          'mode', r.mode, 'rank', r.rank
        ) order by r.rank),
        '[]'::jsonb
      ),
      'own',
      (
        select jsonb_build_object(
          'id', x.user_id::text, 'name', x.player_name, 'score', x.best_score,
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
      'entries',
      coalesce(
        jsonb_agg(jsonb_build_object(
          'id', r.user_id::text, 'name', r.player_name, 'timeMs', r.best_time_ms,
          'mode', r.mode, 'rank', r.rank
        ) order by r.rank),
        '[]'::jsonb
      ),
      'own',
      (
        select jsonb_build_object(
          'id', x.user_id::text, 'name', x.player_name, 'timeMs', x.best_time_ms,
          'mode', x.mode, 'rank', x.rank
        )
        from (
          select user_id, player_name, best_time_ms, mode,
            row_number() over(order by best_time_ms asc, time_achieved_at asc, user_id) as rank
          from public.tournifoule_account_records
          where mode = m and best_time_ms is not null
        ) x where x.user_id = p_user_id
      ),
      'total', count(*)
    ) into time_data
    from (
      select user_id, player_name, best_time_ms, mode,
        row_number() over(order by best_time_ms asc, time_achieved_at asc, user_id) as rank
      from public.tournifoule_account_records
      where mode = m and best_time_ms is not null
    ) r;

    score_boards := score_boards || jsonb_build_object(m, score_data);
    time_boards := time_boards || jsonb_build_object(m, time_data);
  end loop;

  return jsonb_build_object('scores', score_boards, 'times', time_boards);
end;
$$;