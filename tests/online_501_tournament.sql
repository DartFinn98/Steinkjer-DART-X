-- Run against an isolated test project after installing the application schema
-- and online_501.sql. Synthetic rows are rolled back.
begin;

insert into auth.users (id) values
  ('a0000000-0000-0000-0000-000000000001'),
  ('a0000000-0000-0000-0000-000000000002');
insert into public.club_admins (user_id) values ('a0000000-0000-0000-0000-000000000001');
insert into public.club_signups (id, event_date, player_name, signed_up_by) values
  ('online-test-one', '2035-01-01', 'Test en', 'a0000000-0000-0000-0000-000000000001'),
  ('online-test-two', '2035-01-01', 'Test to', 'a0000000-0000-0000-0000-000000000002');
insert into public.club_tournaments (event_date, participants, matches) values (
  '2035-01-01',
  '[{"signupId":"online-test-one","availability":"ready"},{"signupId":"online-test-two","availability":"ready"}]',
  '[{"id":"online-test-match","phase":"pool","roundNumber":0,"playerOneSignupId":"online-test-one","playerTwoSignupId":"online-test-two","winnerSignupId":null,"bestOfLegs":3}]'
);

set local role authenticated;
do $$
declare
  game public.online_501_matches;
  tournament_match jsonb;
  rejected boolean := false;
  affected integer;
begin
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  perform public.online_501_confirm_tournament_signup('online-test-one');
  if exists (select 1 from public.online_501_tournament_candidates()) then
    raise exception 'Unconfirmed opponent was offered';
  end if;
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', true);
  perform public.online_501_confirm_tournament_signup('online-test-two');
  select * into game from public.online_501_invite_tournament('2035-01-01', 'online-test-match');
  begin
    perform public.online_501_respond(game.id, true);
  exception when raise_exception then
    if sqlerrm <> 'Invitasjonen finnes ikke eller er allerede besvart.' then raise; end if;
    rejected := true;
  end;
  if not rejected then raise exception 'Inviter accepted their own invitation'; end if;
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  select * into game from public.online_501_respond(game.id, true);
  if game.status <> 'active' or game.invited_by <> game.player_two then
    raise exception 'Acceptance failed when player two invited';
  end if;
  if (select matches #>> '{0,inProgress,onlineMatchId}' from public.club_tournaments
      where event_date = '2035-01-01') is distinct from game.id::text then
    raise exception 'Tournament reservation missing';
  end if;
  rejected := false;
  begin
    update public.club_tournaments set matches = '[]' where event_date = '2035-01-01';
  exception when raise_exception then
    if sqlerrm <> 'Nettkampen kan bare endres av spillerne i nettkampen.' then raise; end if;
    rejected := true;
  end;
  if not rejected then raise exception 'Active online match could be overwritten'; end if;
  rejected := false;
  begin
    perform public.update_club_tournament_match(
      '2035-01-01', 'online-test-match', 'save-progress',
      (select (matches #> '{0,inProgress}') - 'onlineMatchId'
       from public.club_tournaments where event_date = '2035-01-01')
    );
  exception when raise_exception then
    if sqlerrm <> 'Nettkampen kan bare endres av spillerne i nettkampen.' then raise; end if;
    rejected := true;
  end;
  if not rejected then raise exception 'Local progress overwrote an active online match'; end if;
  rejected := false;
  begin
    delete from public.club_tournaments where event_date = '2035-01-01';
  exception when raise_exception then
    if sqlerrm <> 'Turneringen har en pågående nettkamp.' then raise; end if;
    rejected := true;
  end;
  if not rejected then raise exception 'Active tournament could be deleted'; end if;
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', true);
  update public.club_tournaments set matches = '[]' where event_date = '2035-01-01';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Non-admin modified the tournament'; end if;
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  select * into game from public.online_501_cancel(game.id, game.revision);
  select matches -> 0 into tournament_match from public.club_tournaments where event_date = '2035-01-01';
  if game.status <> 'cancelled' or tournament_match ? 'inProgress'
    or tournament_match ->> 'winnerSignupId' is not null then
    raise exception 'Cancellation did not restore the tournament match';
  end if;
end;
$$;

do $$
declare
  game public.online_501_matches;
  tournament_match jsonb;
  rejected boolean := false;
begin
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  select * into game from public.online_501_invite_tournament('2035-01-01', 'online-test-match');
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', true);
  select * into game from public.online_501_respond(game.id, true);
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  select * into game from public.online_501_throw(game.id, game.revision, gen_random_uuid(), 180, 3, false, false);
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', true);
  select * into game from public.online_501_throw(game.id, game.revision, gen_random_uuid(), 0, 3, false, false);
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  select * into game from public.online_501_throw(game.id, game.revision, gen_random_uuid(), 180, 3, false, false);
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', true);
  select * into game from public.online_501_throw(game.id, game.revision, gen_random_uuid(), 0, 3, false, false);
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  select * into game from public.online_501_throw(game.id, game.revision, gen_random_uuid(), 141, 3, true, false);
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', true);
  select * into game from public.online_501_throw(game.id, game.revision, gen_random_uuid(), 0, 3, false, false);
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  select * into game from public.online_501_throw(game.id, game.revision, gen_random_uuid(), 180, 3, false, false);
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', true);
  select * into game from public.online_501_throw(game.id, game.revision, gen_random_uuid(), 0, 3, false, false);
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  select * into game from public.online_501_throw(game.id, game.revision, gen_random_uuid(), 180, 3, false, false);
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', true);
  select * into game from public.online_501_throw(game.id, game.revision, gen_random_uuid(), 0, 3, false, false);
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  select * into game from public.online_501_throw(game.id, game.revision, gen_random_uuid(), 141, 3, true, false);
  select matches -> 0 into tournament_match from public.club_tournaments where event_date = '2035-01-01';
  if game.status <> 'awaiting_confirmation' or tournament_match ->> 'winnerSignupId' is not null then
    raise exception 'Result finalized without confirmation';
  end if;
  begin
    perform public.online_501_confirm_result(game.id, game.revision);
  exception when raise_exception then
    if sqlerrm <> 'Bare motstanderen kan bekrefte sluttresultatet.' then raise; end if;
    rejected := true;
  end;
  if not rejected then raise exception 'Winner confirmed their own result'; end if;
  select * into game from public.online_501_undo(game.id, game.revision);
  if game.status <> 'active' or game.player_one_score <> 141 or game.player_one_legs <> 1 then
    raise exception 'Final visit could not be undone';
  end if;
  select * into game from public.online_501_throw(game.id, game.revision, gen_random_uuid(), 141, 3, true, false);
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', true);
  select * into game from public.online_501_confirm_result(game.id, game.revision);
  select matches -> 0 into tournament_match from public.club_tournaments where event_date = '2035-01-01';
  if game.status <> 'finished' or tournament_match ->> 'winnerSignupId' is distinct from 'online-test-one'
    or (tournament_match ->> 'playerOneLegs')::integer is distinct from 2
    or (tournament_match #>> '{playerStats,0,tons}')::integer is distinct from 6
    or (tournament_match #>> '{playerStats,0,oneEighties}')::integer is distinct from 4
    or (tournament_match #>> '{playerStats,0,highestCheckout}')::integer is distinct from 141
    or (tournament_match #>> '{playerStats,0,fastestCheckoutDarts}')::integer is distinct from 9 then
    raise exception 'Confirmed result or statistics were incorrect';
  end if;
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  rejected := false;
  begin
    update public.club_tournaments set matches = '[]' where event_date = '2035-01-01';
  exception when raise_exception then
    if sqlerrm <> 'Turneringen er oppdatert med et nettresultat. Oppdater oversikten før du lagrer.' then raise; end if;
    rejected := true;
  end;
  if not rejected then raise exception 'Confirmed online result could be overwritten by stale data'; end if;
  perform public.update_club_tournament_match(
    '2035-01-01', 'online-test-match', 'edit-result', null, null, 0, 2
  );
  if (select matches #>> '{0,winnerSignupId}' from public.club_tournaments
      where event_date = '2035-01-01') is distinct from 'online-test-two' then
    raise exception 'Admin could not correct the confirmed result';
  end if;
  perform public.update_club_tournament_match('2035-01-01', 'online-test-match', 'undo-result');
  select matches -> 0 into tournament_match from public.club_tournaments where event_date = '2035-01-01';
  if tournament_match ->> 'winnerSignupId' is not null or tournament_match ? 'playerStats'
    or tournament_match ->> 'onlineResultId' is distinct from game.id::text then
    raise exception 'Admin could not undo the confirmed result';
  end if;
end;
$$;
do $$
declare
  game public.online_501_matches;
begin
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  select * into game from public.online_501_invite_tournament('2035-01-01', 'online-test-match');
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', true);
  perform public.online_501_respond(game.id, true);
end;
$$;
reset role;
update public.online_501_matches set
  status = 'bull_off', player_one_legs = 1, player_one_darts = 42, player_two_darts = 42
where tournament_event_date = '2035-01-01'
  and tournament_match_id = 'online-test-match' and status = 'active';
set local role authenticated;
do $$
declare
  game public.online_501_matches;
  tournament_match jsonb;
begin
  select * into game from public.online_501_matches
    where tournament_event_date = '2035-01-01' and tournament_match_id = 'online-test-match'
      and status = 'bull_off';
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000001', true);
  select * into game from public.online_501_bull_vote(game.id, game.revision, game.player_one);
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000002', true);
  select * into game from public.online_501_bull_vote(game.id, game.revision, game.player_one);
  if game.status <> 'awaiting_confirmation' or game.winner <> game.player_one then
    raise exception 'Bull-off did not wait for final result confirmation';
  end if;
  select * into game from public.online_501_confirm_result(game.id, game.revision);
  select matches -> 0 into tournament_match from public.club_tournaments where event_date = '2035-01-01';
  if game.status <> 'finished' or tournament_match ->> 'onlineResultId' is distinct from game.id::text
    or tournament_match ->> 'winnerSignupId' is distinct from 'online-test-one' then
    raise exception 'Bull-off result was not confirmed';
  end if;
end;
$$;
rollback;
