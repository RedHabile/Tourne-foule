create table if not exists public.tournifoule_account_records (
  user_id uuid not null references auth.users(id) on delete cascade,
  player_name text not null check (char_length(player_name) between 2 and 20),
  mode text not null check (mode in ('express','classic','marathon')),
  best_score bigint not null default 0 check (best_score >= 0),
  best_time_ms bigint,
  score_achieved_at timestamptz not null default now(),
  time_achieved_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, mode),
  check (best_time_ms is null or best_time_ms > 0)
);
create index if not exists tournifoule_account_score_idx on public.tournifoule_account_records(mode, best_score desc, score_achieved_at asc);
create index if not exists tournifoule_account_time_idx on public.tournifoule_account_records(mode, best_time_ms asc, time_achieved_at asc) where best_time_ms is not null;
alter table public.tournifoule_account_records enable row level security;
revoke all on table public.tournifoule_account_records from public, anon, authenticated;
grant all on table public.tournifoule_account_records to service_role;

create or replace function public.tournifoule_account_submit(p_user_id uuid, p_player_name text, p_mode text, p_score bigint, p_time_ms bigint default null)
returns boolean language plpgsql security invoker set search_path = ''
as $$
begin
  if p_user_id is null or p_player_name is null or char_length(p_player_name) not between 2 and 20
    or p_mode not in ('express','classic','marathon') or p_score < 0
    or (p_time_ms is not null and p_time_ms <= 0) then raise exception 'invalid_record'; end if;
  insert into public.tournifoule_account_records(user_id,player_name,mode,best_score,best_time_ms,score_achieved_at,time_achieved_at,updated_at)
  values(p_user_id,p_player_name,p_mode,p_score,p_time_ms,now(),case when p_time_ms is null then null else now() end,now())
  on conflict(user_id,mode) do update set
    player_name=excluded.player_name,
    best_score=greatest(public.tournifoule_account_records.best_score,excluded.best_score),
    score_achieved_at=case when excluded.best_score>public.tournifoule_account_records.best_score then now() else public.tournifoule_account_records.score_achieved_at end,
    best_time_ms=case when excluded.best_time_ms is null then public.tournifoule_account_records.best_time_ms
      when public.tournifoule_account_records.best_time_ms is null or excluded.best_time_ms<public.tournifoule_account_records.best_time_ms then excluded.best_time_ms
      else public.tournifoule_account_records.best_time_ms end,
    time_achieved_at=case when excluded.best_time_ms is not null and
      (public.tournifoule_account_records.best_time_ms is null or excluded.best_time_ms<public.tournifoule_account_records.best_time_ms)
      then now() else public.tournifoule_account_records.time_achieved_at end,
    updated_at=now();
  return true;
end;
$$;

create or replace function public.tournifoule_account_get_board(p_user_id uuid)
returns jsonb language plpgsql stable security invoker set search_path = ''
as $$
declare m text; score_boards jsonb:='{}'::jsonb; time_boards jsonb:='{}'::jsonb; score_data jsonb; time_data jsonb;
begin
  foreach m in array array['express','classic','marathon'] loop
    select jsonb_build_object(
      'entries',coalesce(jsonb_agg(jsonb_build_object('id',r.user_id::text,'name',r.player_name,'score',r.best_score,'mode',r.mode,'rank',r.rank) order by r.rank) filter(where r.rank<=50),'[]'::jsonb),
      'own',(select jsonb_build_object('id',x.user_id::text,'name',x.player_name,'score',x.best_score,'mode',x.mode,'rank',x.rank) from
        (select user_id,player_name,best_score,mode,row_number() over(order by best_score desc,score_achieved_at asc,user_id)::integer rank from public.tournifoule_account_records where mode=m) x where x.user_id=p_user_id),
      'total',count(*)) into score_data
    from (select user_id,player_name,best_score,mode,row_number() over(order by best_score desc,score_achieved_at asc,user_id)::integer rank from public.tournifoule_account_records where mode=m) r;
    select jsonb_build_object(
      'entries',coalesce(jsonb_agg(jsonb_build_object('id',r.user_id::text,'name',r.player_name,'timeMs',r.best_time_ms,'mode',r.mode,'rank',r.rank) order by r.rank) filter(where r.rank<=50),'[]'::jsonb),
      'own',(select jsonb_build_object('id',x.user_id::text,'name',x.player_name,'timeMs',x.best_time_ms,'mode',x.mode,'rank',x.rank) from
        (select user_id,player_name,best_time_ms,mode,row_number() over(order by best_time_ms asc,time_achieved_at asc,user_id)::integer rank from public.tournifoule_account_records where mode=m and best_time_ms is not null) x where x.user_id=p_user_id),
      'total',count(*)) into time_data
    from (select user_id,player_name,best_time_ms,mode,row_number() over(order by best_time_ms asc,time_achieved_at asc,user_id)::integer rank from public.tournifoule_account_records where mode=m and best_time_ms is not null) r;
    score_boards:=score_boards||jsonb_build_object(m,score_data);
    time_boards:=time_boards||jsonb_build_object(m,time_data);
  end loop;
  return jsonb_build_object('scores',score_boards,'times',time_boards);
end;
$$;

create or replace function public.tournifoule_account_delete(p_user_id uuid)
returns boolean language plpgsql security invoker set search_path = ''
as $$ begin delete from public.tournifoule_account_records where user_id=p_user_id; return true; end; $$;

revoke all on function public.tournifoule_account_submit(uuid,text,text,bigint,bigint) from public,anon,authenticated;
revoke all on function public.tournifoule_account_get_board(uuid) from public,anon,authenticated;
revoke all on function public.tournifoule_account_delete(uuid) from public,anon,authenticated;
grant execute on function public.tournifoule_account_submit(uuid,text,text,bigint,bigint) to service_role;
grant execute on function public.tournifoule_account_get_board(uuid) to service_role;
grant execute on function public.tournifoule_account_delete(uuid) to service_role;

create or replace function public.tournifoule_admin_reset_for_user()
returns bigint language plpgsql security definer set search_path = ''
as $$
declare next_version bigint;
begin
  if lower(coalesce(auth.jwt()->>'email',''))<>'ethan.ventre2411@gmail.com' then raise exception 'admin_only' using errcode='42501'; end if;
  delete from public.tournifoule_leaderboard;
  delete from public.tournifoule_account_records;
  update public.tournifoule_control set reset_version=reset_version+1,updated_at=now() where id=1 returning reset_version into next_version;
  return coalesce(next_version,0);
end;
$$;
