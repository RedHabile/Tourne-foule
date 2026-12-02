create table public.tournifoule_leaderboard (
  id uuid primary key default gen_random_uuid(),
  device_hash text not null unique check (device_hash ~ '^[a-f0-9]{64}$'),
  player_name text not null check (char_length(player_name) between 2 and 20),
  best_score bigint not null check (best_score between 1 and 8200000000),
  mode text not null check (mode in ('express', 'classic', 'marathon')),
  achieved_at timestamptz not null default now()
);

create index tournifoule_leaderboard_order_idx
  on public.tournifoule_leaderboard (best_score desc, achieved_at asc, id asc);

create table public.tournifoule_rate_limits (
  device_hash text primary key check (device_hash ~ '^[a-f0-9]{64}$'),
  window_started_at timestamptz not null default now(),
  hits integer not null default 0 check (hits >= 0)
);

alter table public.tournifoule_leaderboard enable row level security;
alter table public.tournifoule_rate_limits enable row level security;

revoke all on table public.tournifoule_leaderboard from public, anon, authenticated;
revoke all on table public.tournifoule_rate_limits from public, anon, authenticated;
grant all on table public.tournifoule_leaderboard to service_role;
grant all on table public.tournifoule_rate_limits to service_role;

create or replace function public.tournifoule_bump_rate_limit(p_device_hash text)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_hits integer;
begin
  if p_device_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid_device_hash';
  end if;

  insert into public.tournifoule_rate_limits (device_hash, window_started_at, hits)
  values (p_device_hash, now(), 1)
  on conflict (device_hash) do update
    set hits = case
      when public.tournifoule_rate_limits.window_started_at <= now() - interval '1 minute' then 1
      else public.tournifoule_rate_limits.hits + 1
    end,
    window_started_at = case
      when public.tournifoule_rate_limits.window_started_at <= now() - interval '1 minute' then now()
      else public.tournifoule_rate_limits.window_started_at
    end
  returning hits into v_hits;

  delete from public.tournifoule_rate_limits
  where window_started_at < now() - interval '10 minutes';

  return v_hits;
end;
$$;

create or replace function public.tournifoule_get_board(p_device_hash text default null)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with ranked as (
    select
      id,
      device_hash,
      player_name,
      best_score,
      mode,
      row_number() over (order by best_score desc, achieved_at asc, id asc)::integer as rank
    from public.tournifoule_leaderboard
  )
  select jsonb_build_object(
    'entries',
    coalesce(
      (select jsonb_agg(
        jsonb_build_object(
          'id', id::text,
          'name', player_name,
          'score', best_score,
          'mode', mode,
          'rank', rank
        ) order by rank
      ) from ranked where rank <= 50),
      '[]'::jsonb
    ),
    'own',
    (select jsonb_build_object(
      'id', id::text,
      'name', player_name,
      'score', best_score,
      'mode', mode,
      'rank', rank
    ) from ranked where device_hash = p_device_hash),
    'total',
    (select count(*) from ranked)
  );
$$;

create or replace function public.tournifoule_submit_score(
  p_device_hash text,
  p_player_name text,
  p_score bigint,
  p_mode text
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.tournifoule_leaderboard (
    device_hash, player_name, best_score, mode, achieved_at
  )
  values (
    p_device_hash, p_player_name, p_score, p_mode, now()
  )
  on conflict (device_hash) do update
    set player_name = excluded.player_name,
        best_score = greatest(public.tournifoule_leaderboard.best_score, excluded.best_score),
        mode = case
          when excluded.best_score > public.tournifoule_leaderboard.best_score then excluded.mode
          else public.tournifoule_leaderboard.mode
        end,
        achieved_at = case
          when excluded.best_score > public.tournifoule_leaderboard.best_score then now()
          else public.tournifoule_leaderboard.achieved_at
        end;
  return true;
end;
$$;

create or replace function public.tournifoule_delete_score(p_device_hash text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.tournifoule_leaderboard where device_hash = p_device_hash;
  return true;
end;
$$;

revoke all on function public.tournifoule_bump_rate_limit(text) from public, anon, authenticated;
revoke all on function public.tournifoule_get_board(text) from public, anon, authenticated;
revoke all on function public.tournifoule_submit_score(text, text, bigint, text) from public, anon, authenticated;
revoke all on function public.tournifoule_delete_score(text) from public, anon, authenticated;

grant execute on function public.tournifoule_bump_rate_limit(text) to service_role;
grant execute on function public.tournifoule_get_board(text) to service_role;
grant execute on function public.tournifoule_submit_score(text, text, bigint, text) to service_role;
grant execute on function public.tournifoule_delete_score(text) to service_role;
