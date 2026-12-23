-- Run against an isolated test project after installing supabase/online_501.sql.
-- All synthetic accounts and matches are rolled back.
begin;

insert into auth.users (id) values
  ('a0000000-0000-0000-0000-000000000001'),
  ('a0000000-0000-0000-0000-000000000002'),
  ('a0000000-0000-0000-0000-000000000003');

insert into public.online_501_matches (
  id, player_one, player_two, invited_by, player_one_name, player_two_name,
  best_of_legs, leg_starter, current_player, status
) values (
  'b0000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000002',
  'a0000000-0000-0000-0000-000000000001',
  'Test en', 'Test to', 3,
  'a0000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000001', 'active'
);

insert into public.scoreboard_preferences (user_id, player_background, player_text) values
  ('a0000000-0000-0000-0000-000000000001', '#000000', '#FFFFFF'),
  ('a0000000-0000-0000-0000-000000000002', '#112233', '#FFFFFF'),
  ('a0000000-0000-0000-0000-000000000003', '#223344', '#FFFFFF');

do $$
begin
  if not public.online_501_visit_possible(180, 3)
    or public.online_501_visit_possible(179, 3)
    or public.online_501_visit_possible(61, 1)
    or not public.online_501_visit_possible(50, 1)
    or not public.online_501_visit_possible(0, 3)
    or public.online_501_visit_possible(121, 2)
    or not public.online_501_checkout_possible(170, 3)
    or public.online_501_checkout_possible(169, 3)
    or not public.online_501_checkout_possible(50, 1)
    or public.online_501_checkout_possible(60, 1)
    or not public.online_501_checkout_possible(101, 2)
    or public.online_501_checkout_possible(111, 2) then
    raise exception 'Checkout validation failed';
  end if;
end;
$$;

set local role authenticated;
do $$
declare
  game public.online_501_matches;
  rejected boolean;
begin
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000003', true);
  if exists (select 1 from public.online_501_player_colors()) then
    raise exception 'Third party can see match colors';
  end if;
  if exists (select 1 from public.online_501_matches where id = 'b0000000-0000-0000-0000-000000000001') then
    raise exception 'Third party can read match';
  end if;
  rejected := false;
  begin
    perform public.online_501_throw('b0000000-0000-0000-0000-000000000001', 0,
      'c0000000-0000-0000-0000-000000000001', 100, 3, false, false);
  exception when raise_exception then
    if sqlerrm <> 'Kampen finnes ikke eller du er ikke med i den.' then raise; end if;
    rejected := true;
  end;
  if not rejected then raise exception 'Third party can score'; end if;

  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', true);
  rejected := false;
  begin
    perform public.online_501_throw('b0000000-0000-0000-0000-000000000001', 0,
      'c0000000-0000-0000-0000-000000000001', 100, 3, false, false);
  exception when raise_exception then
    if sqlerrm <> 'Det er ikke din tur.' then raise; end if;
    rejected := true;
  end;
  if not rejected then raise exception 'Opponent can score out of turn'; end if;

  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  if (select count(*) from public.online_501_player_colors()) <> 2 then
    raise exception 'Match colors are not available to the players';
  end if;
  rejected := false;
  begin
    perform public.online_501_throw('b0000000-0000-0000-0000-000000000001', 0,
      'c0000000-0000-0000-0000-000000000001', 179, 3, false, false);
  exception when raise_exception then
    if sqlerrm <> 'Denne poengsummen er ikke mulig med valgt antall piler.' then raise; end if;
    rejected := true;
  end;
  if not rejected then raise exception 'Impossible score accepted'; end if;
  select * into game from public.online_501_throw('b0000000-0000-0000-0000-000000000001', 0,
    'c0000000-0000-0000-0000-000000000001', 100, 3, false, false);
  if game.player_one_score <> 401 or game.revision <> 1 then raise exception 'Scoring failed'; end if;
  select * into game from public.online_501_throw('b0000000-0000-0000-0000-000000000001', 0,
    'c0000000-0000-0000-0000-000000000001', 100, 3, false, false);
  if game.player_one_score <> 401 or game.revision <> 1 then raise exception 'Retry duplicated score'; end if;

  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', true);
  rejected := false;
  begin
    perform public.online_501_throw('b0000000-0000-0000-0000-000000000001', 0,
      'c0000000-0000-0000-0000-000000000002', 100, 3, false, false);
  exception when raise_exception then
    if sqlerrm <> 'Kampen er oppdatert. Oppdater stillingen før du fører.' then raise; end if;
    rejected := true;
  end;
  if not rejected then raise exception 'Stale revision accepted'; end if;
  select * into game from public.online_501_throw('b0000000-0000-0000-0000-000000000001', 1,
    'c0000000-0000-0000-0000-000000000002', 100, 3, false, false);
  if game.player_two_score <> 401 or game.revision <> 2 then raise exception 'Opponent scoring failed'; end if;
end;
$$;
reset role;

update public.online_501_matches set
  player_one_darts = 39, player_two_darts = 42,
  current_player = player_one, revision = 0, visits = '[]'::jsonb
where id = 'b0000000-0000-0000-0000-000000000001';

set local role authenticated;
do $$
declare
  game public.online_501_matches;
  rejected boolean := false;
begin
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  select * into game from public.online_501_throw('b0000000-0000-0000-0000-000000000001', 0,
    'c0000000-0000-0000-0000-000000000003', 0, 1, false, false);
  if game.current_player <> game.player_one or game.status <> 'active' then
    raise exception 'Player with darts remaining lost their turn';
  end if;
  begin
    perform public.online_501_throw('b0000000-0000-0000-0000-000000000001', 1,
      'c0000000-0000-0000-0000-000000000004', 0, 3, false, false);
  exception when raise_exception then
    if sqlerrm <> 'Du kan ikke kaste mer enn 42 piler i et legg.' then raise; end if;
    rejected := true;
  end;
  if not rejected then raise exception 'Allowed more than 42 darts'; end if;
  select * into game from public.online_501_throw('b0000000-0000-0000-0000-000000000001', 1,
    'c0000000-0000-0000-0000-000000000004', 0, 2, false, false);
  if game.status <> 'bull_off' or game.player_one_darts <> 42 or game.player_two_darts <> 42 then
    raise exception 'Bull-off did not start after 42 darts each';
  end if;
end;
$$;
reset role;

insert into public.club_signups (id, event_date, player_name, signed_up_by)
values ('test-online-signup', '2035-01-01', 'Test en', 'a0000000-0000-0000-0000-000000000001');

set local role authenticated;
do $$
declare
  rejected boolean := false;
  is_confirmed boolean;
begin
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', true);
  begin
    perform public.online_501_confirm_tournament_signup('test-online-signup');
  exception when raise_exception then
    if sqlerrm <> 'Du kan bare bekrefte din egen påmelding.' then raise; end if;
    rejected := true;
  end;
  if not rejected then raise exception 'Another user confirmed the signup'; end if;
  if exists (select 1 from public.online_501_my_tournament_signups()) then
    raise exception 'Another user can see the signup';
  end if;
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  select confirmed into is_confirmed from public.online_501_my_tournament_signups()
    where signup_id = 'test-online-signup';
  if is_confirmed is distinct from false then raise exception 'Signup was already confirmed'; end if;
  perform public.online_501_confirm_tournament_signup('test-online-signup');
  select confirmed into is_confirmed from public.online_501_my_tournament_signups()
    where signup_id = 'test-online-signup';
  if is_confirmed is distinct from true then raise exception 'Confirmation failed'; end if;
end;
$$;
reset role;
update public.club_signups set player_name = 'Annet navn' where id = 'test-online-signup';
update public.club_signups set player_name = 'Test en' where id = 'test-online-signup';
set local role authenticated;
do $$
declare
  is_confirmed boolean;
begin
  select confirmed into is_confirmed from public.online_501_my_tournament_signups()
    where signup_id = 'test-online-signup';
  if is_confirmed is distinct from false then raise exception 'Confirmation survived signup changes'; end if;
end;
$$;
rollback;
