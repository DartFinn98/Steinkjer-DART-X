-- Run against an isolated test project after online_tournaments.sql.
-- Synthetic users and tournament data are rolled back.
begin;

insert into auth.users (id, email_confirmed_at, raw_user_meta_data)
select ('d0000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid,
  now(), jsonb_build_object('display_name', 'Turneringstest ' || n)
from generate_series(1, 32) n;

set local role authenticated;
do $$
declare
  organizer uuid := 'd0000000-0000-0000-0000-000000000001';
  player uuid;
  tournament uuid;
  first_fixture public.online_tournament_fixtures;
  second_fixture public.online_tournament_fixtures;
  other_fixture public.online_tournament_fixtures;
  game public.online_501_matches;
  first_game uuid;
  second_game uuid;
  result_rejected boolean;
  score integer;
begin
  perform set_config('request.jwt.claim.sub', organizer::text, true);
  tournament := public.online_tournament_create('Testturnering', now(), 3::smallint);
  for player in select ('d0000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid from generate_series(1, 4) n loop
    perform set_config('request.jwt.claim.sub', player::text, true);
    perform public.online_tournament_join(tournament);
  end loop;
  perform set_config('request.jwt.claim.sub', organizer::text, true);
  perform public.online_tournament_start(tournament);
  if (select count(*) from public.online_tournament_fixtures where tournament_id = tournament and phase = 'pool') <> 6 then
    raise exception 'Four-player pool did not produce six matches';
  end if;

  select * into first_fixture from public.online_tournament_fixtures where tournament_id = tournament order by position limit 1;
  select * into second_fixture from public.online_tournament_fixtures
    where tournament_id = tournament
      and player_one not in (first_fixture.player_one, first_fixture.player_two)
      and player_two not in (first_fixture.player_one, first_fixture.player_two);
  perform set_config('request.jwt.claim.sub', first_fixture.player_one::text, true);
  first_game := public.online_tournament_invite(first_fixture.id);
  perform set_config('request.jwt.claim.sub', second_fixture.player_one::text, true);
  second_game := public.online_tournament_invite(second_fixture.id);
  if first_game = second_game then raise exception 'Independent games were not created'; end if;
  perform set_config('request.jwt.claim.sub', first_fixture.player_two::text, true);
  select * into game from public.online_501_respond(first_game, true);
  if game.status <> 'active' then raise exception 'First game did not start'; end if;
  perform set_config('request.jwt.claim.sub', second_fixture.player_two::text, true);
  select * into game from public.online_501_respond(second_game, true);
  if game.status <> 'active' then raise exception 'Second game did not start'; end if;

  select * into other_fixture from public.online_tournament_fixtures
    where tournament_id = tournament and id not in (first_fixture.id, second_fixture.id)
      and first_fixture.player_one in (player_one, player_two) limit 1;
  perform set_config('request.jwt.claim.sub', first_fixture.player_one::text, true);
  result_rejected := false;
  begin
    perform public.online_tournament_invite(other_fixture.id);
  exception when raise_exception then
    if sqlerrm <> 'En av spillerne har allerede en åpen nettkamp eller invitasjon.' then raise; end if;
    result_rejected := true;
  end;
  if not result_rejected then raise exception 'A player was invited to two simultaneous tournament games'; end if;
  perform set_config('request.jwt.claim.sub', 'd0000000-0000-0000-0000-000000000002', true);
  result_rejected := false;
  begin
    perform public.online_tournament_walkover(second_fixture.id, second_fixture.player_one);
  exception when raise_exception then
    if sqlerrm <> 'Bare arrangøren kan gi walkover.' then raise; end if;
    result_rejected := true;
  end;
  if not result_rejected then raise exception 'A non-organizer could award a walkover'; end if;

  perform set_config('request.jwt.claim.sub', first_fixture.player_two::text, true);
  select * into game from public.online_501_matches where id = first_game;
  if game.status <> 'active' then raise exception 'First game stopped when second game started'; end if;
  while game.status = 'active' loop
    perform set_config('request.jwt.claim.sub', game.current_player::text, true);
    score := case when game.current_player <> first_fixture.player_one then 0
      when game.player_one_score > 141 then 180 else 141 end;
    select * into game from public.online_501_throw(game.id, game.revision, gen_random_uuid(), score, 3, score = 141, false);
  end loop;
  if game.status <> 'awaiting_confirmation' or game.winner <> first_fixture.player_one
    or (select winner from public.online_tournament_fixtures where id = first_fixture.id) is not null then
    raise exception 'Result advanced before opponent confirmation';
  end if;
  result_rejected := false;
  perform set_config('request.jwt.claim.sub', first_fixture.player_one::text, true);
  begin
    perform public.online_tournament_confirm_result(game.id, game.revision);
  exception when raise_exception then
    if sqlerrm <> 'Bare motstanderen kan bekrefte et oppdatert sluttresultat.' then raise; end if;
    result_rejected := true;
  end;
  if not result_rejected then raise exception 'Winner could confirm own result'; end if;
  perform set_config('request.jwt.claim.sub', first_fixture.player_two::text, true);
  perform public.online_tournament_confirm_result(game.id, game.revision);
  if (select winner from public.online_tournament_fixtures where id = first_fixture.id) <> first_fixture.player_one then
    raise exception 'Confirmed result was not saved';
  end if;

  perform set_config('request.jwt.claim.sub', organizer::text, true);
  perform public.online_tournament_walkover(second_fixture.id, second_fixture.player_one);
  if (select game_id from public.online_tournament_fixtures where id = second_fixture.id) is not null
    or not (select walkover from public.online_tournament_fixtures where id = second_fixture.id) then
    raise exception 'Walkover did not cancel the active game';
  end if;
  perform set_config('request.jwt.claim.sub', second_fixture.player_one::text, true);
  if (select status from public.online_501_matches where id = second_game) <> 'cancelled' then
    raise exception 'Open game was not cancelled for walkover';
  end if;
  perform set_config('request.jwt.claim.sub', organizer::text, true);
  for other_fixture in select * from public.online_tournament_fixtures
    where tournament_id = tournament and phase = 'pool' and winner is null order by position loop
    perform public.online_tournament_walkover(other_fixture.id, other_fixture.player_one);
  end loop;
  if (select status from public.online_tournaments where id = tournament) <> 'cup'
    or (select count(*) from public.online_tournament_fixtures where tournament_id = tournament and phase = 'cup') <> 2 then
    raise exception 'All four players did not advance to the cup';
  end if;
  while (select status from public.online_tournaments where id = tournament) = 'cup' loop
    select f.* into other_fixture from public.online_tournament_fixtures f
    join public.online_tournaments t on t.id = f.tournament_id and t.cup_round = f.round_number
    where f.tournament_id = tournament and f.phase = 'cup' and f.winner is null
    order by f.position limit 1;
    if not found then raise exception 'Cup stalled'; end if;
    perform public.online_tournament_walkover(other_fixture.id, other_fixture.player_one);
  end loop;
  if (select status from public.online_tournaments where id = tournament) <> 'finished'
    or (select winner_id from public.online_tournaments where id = tournament) <> other_fixture.player_one then
    raise exception 'Final did not finish tournament';
  end if;
end;
$$;

do $$
declare
  first_player uuid := 'd0000000-0000-0000-0000-000000000001';
  fourth_player uuid := 'd0000000-0000-0000-0000-000000000004';
  tournament uuid;
  player uuid;
  fixture public.online_tournament_fixtures;
begin
  perform set_config('request.jwt.claim.sub', first_player::text, true);
  tournament := public.online_tournament_create('Innbyrdes test', now(), 3::smallint);
  for player in select ('d0000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid from generate_series(1, 4) n loop
    perform set_config('request.jwt.claim.sub', player::text, true);
    perform public.online_tournament_join(tournament);
  end loop;
  perform set_config('request.jwt.claim.sub', first_player::text, true);
  perform public.online_tournament_start(tournament);
  for fixture in select * from public.online_tournament_fixtures where tournament_id = tournament order by position loop
    perform public.online_tournament_walkover(fixture.id,
      case when fixture.player_one = first_player and fixture.player_two = fourth_player then fixture.player_two else fixture.player_one end);
  end loop;
  if exists (
    select 1 from public.online_tournament_standings(tournament)
    where place <> right(user_id::text, 1)::integer
  ) then
    raise exception 'Head-to-head did not break ties with equal wins and leg difference';
  end if;
end;
$$;

do $$
declare
  organizer uuid := 'd0000000-0000-0000-0000-000000000001';
  tournament uuid;
  player uuid;
  fixture public.online_tournament_fixtures;
  participant_count integer;
  pool_count integer;
  iterations integer;
begin
  for participant_count in 4..32 loop
    perform set_config('request.jwt.claim.sub', organizer::text, true);
    tournament := public.online_tournament_create('Størrelsestest', now(), 3::smallint);
    for player in select ('d0000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
      from generate_series(1, participant_count) n loop
      perform set_config('request.jwt.claim.sub', player::text, true);
      perform public.online_tournament_join(tournament);
    end loop;
    perform set_config('request.jwt.claim.sub', organizer::text, true);
    perform public.online_tournament_start(tournament);
    pool_count := (participant_count + 3) / 4;
    if (select count(distinct pool_number) from public.online_tournament_players where tournament_id = tournament) <> pool_count
      or exists (select 1 from public.online_tournament_players where tournament_id = tournament
        group by pool_number having count(*) < 2 or count(*) > 4) then
      raise exception 'Incorrect pools for % participants', participant_count;
    end if;
    for fixture in select * from public.online_tournament_fixtures
      where tournament_id = tournament and phase = 'pool' order by position loop
      perform public.online_tournament_walkover(fixture.id, fixture.player_one);
    end loop;
    if (select count(distinct player_id) from (
      select player_one as player_id from public.online_tournament_fixtures where tournament_id = tournament and phase = 'cup' and round_number = 1
      union all
      select player_two from public.online_tournament_fixtures where tournament_id = tournament and phase = 'cup' and round_number = 1 and player_two is not null
    ) qualifiers) <> (case when participant_count < 16 then participant_count else pool_count * 2 end) then
      raise exception 'Incorrect number of qualifiers for % participants', participant_count;
    end if;
    if exists (
      select 1 from public.online_tournament_standings(tournament) standing
      where (participant_count < 16 or standing.place <= 2) is distinct from exists (
        select 1 from public.online_tournament_fixtures f
        where f.tournament_id = tournament and f.phase = 'cup' and f.round_number = 1
          and standing.user_id in (f.player_one, f.player_two)
      )
    ) then
      raise exception 'Wrong players qualified for % participants', participant_count;
    end if;
    iterations := 0;
    while (select status from public.online_tournaments where id = tournament) = 'cup' loop
      iterations := iterations + 1;
      if iterations > 32 then raise exception 'Cup did not finish for % participants', participant_count; end if;
      select f.* into fixture from public.online_tournament_fixtures f
      join public.online_tournaments t on t.id = f.tournament_id and t.cup_round = f.round_number
      where f.tournament_id = tournament and f.phase = 'cup' and f.winner is null
      order by f.position limit 1;
      if not found then raise exception 'Cup stalled for % participants', participant_count; end if;
      perform public.online_tournament_walkover(fixture.id, fixture.player_one);
    end loop;
    if (select status from public.online_tournaments where id = tournament) <> 'finished' then
      raise exception 'Tournament did not finish for % participants', participant_count;
    end if;
  end loop;
end;
$$;
rollback;
