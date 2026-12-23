-- Run against an isolated test project after both online 501 SQL files.
begin;

insert into auth.users (id) values
  ('a0000000-0000-0000-0000-000000000011'),
  ('a0000000-0000-0000-0000-000000000012');

insert into public.online_501_matches (
  id, player_one, player_two, invited_by, player_one_name, player_two_name,
  best_of_legs, leg_starter, current_player, status, player_one_score, visits
) values (
  'b0000000-0000-0000-0000-000000000011',
  'a0000000-0000-0000-0000-000000000011', 'a0000000-0000-0000-0000-000000000012',
  'a0000000-0000-0000-0000-000000000011', 'Spiller en', 'Spiller to', 3,
  'a0000000-0000-0000-0000-000000000011', 'a0000000-0000-0000-0000-000000000012', 'active', 401,
  '[{"player":"a0000000-0000-0000-0000-000000000011","total":100,"dartsThrown":3,"bust":false,"checkout":false,"legNumber":1},{"player":"a0000000-0000-0000-0000-000000000011","total":50,"dartsThrown":3,"bust":true,"checkout":false,"legNumber":1}]'
), (
  'b0000000-0000-0000-0000-000000000012',
  'a0000000-0000-0000-0000-000000000011', 'a0000000-0000-0000-0000-000000000012',
  'a0000000-0000-0000-0000-000000000011', 'Spiller en', 'Spiller to', 3,
  'a0000000-0000-0000-0000-000000000011', 'a0000000-0000-0000-0000-000000000011', 'pending', 501, '[]'
);

set local role anon;
do $$
declare
  board record;
begin
  select * into strict board from public.online_501_live_matches()
    where match_id = 'b0000000-0000-0000-0000-000000000011';
  if board.player_one_score <> 401 or board.player_one_average <> 50
    or board.player_one_last_visit <> 'BUST' or board.player_two_average <> 0
    or board.active_index <> 1 or board.leg_number <> 1 or board.finished then
    raise exception 'Incorrect public live scores';
  end if;
  if exists (select 1 from public.online_501_live_matches() where match_id = 'b0000000-0000-0000-0000-000000000012') then
    raise exception 'Pending invitation is public';
  end if;
  begin
    perform 1 from public.online_501_matches;
    raise exception 'Anonymous users can read private matches';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
update public.online_501_matches set status = 'bull_off' where id = 'b0000000-0000-0000-0000-000000000011';
set local role anon;
do $$
begin
  if not exists (select 1 from public.online_501_live_matches() where match_id = 'b0000000-0000-0000-0000-000000000011' and active_index = -1 and not finished and bull_off) then
    raise exception 'Bull-off match is not shown correctly';
  end if;
end;
$$;
reset role;
update public.online_501_matches set status = 'awaiting_confirmation', player_one_legs = 2 where id = 'b0000000-0000-0000-0000-000000000011';
set local role anon;
do $$
begin
  if not exists (select 1 from public.online_501_live_matches() where match_id = 'b0000000-0000-0000-0000-000000000011' and finished and leg_number = 2) then
    raise exception 'Result awaiting confirmation is not shown correctly';
  end if;
end;
$$;
reset role;
update public.online_501_matches set status = 'finished' where id = 'b0000000-0000-0000-0000-000000000011';
set local role anon;
do $$
begin
  if exists (select 1 from public.online_501_live_matches() where match_id = 'b0000000-0000-0000-0000-000000000011') then
    raise exception 'Finished match remains public in live overview';
  end if;
end;
$$;
rollback;
