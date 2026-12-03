-- Raise the old 8.2-billion ceiling without changing existing scores or mode multipliers.
alter table public.tournifoule_leaderboard
  drop constraint if exists tournifoule_leaderboard_best_score_check;

alter table public.tournifoule_leaderboard
  add constraint tournifoule_leaderboard_best_score_check
  check (best_score between 1 and 9007199254740991);
