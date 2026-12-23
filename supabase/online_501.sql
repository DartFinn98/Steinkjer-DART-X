-- Online matches are private to the invited accounts. Changes go through
-- server-side functions so a client cannot submit for another player.
create table if not exists public.online_501_matches (
  id uuid primary key default gen_random_uuid(),
  player_one uuid not null references auth.users(id),
  player_two uuid not null references auth.users(id),
  invited_by uuid not null references auth.users(id),
  player_one_name text not null,
  player_two_name text not null,
  status text not null default 'pending' check (status in ('pending', 'active', 'bull_off', 'awaiting_confirmation', 'declined', 'cancelled', 'finished')),
  tournament_event_date date,
  tournament_match_id text,
  player_one_signup_id text,
  player_two_signup_id text,
  best_of_legs smallint not null check (best_of_legs in (3, 5, 7, 9)),
  player_one_score smallint not null default 501 check (player_one_score between 0 and 501),
  player_two_score smallint not null default 501 check (player_two_score between 0 and 501),
  player_one_legs smallint not null default 0,
  player_two_legs smallint not null default 0,
  leg_starter uuid not null references auth.users(id),
  current_player uuid not null references auth.users(id),
  winner uuid references auth.users(id),
  player_one_darts smallint not null default 0,
  player_two_darts smallint not null default 0,
  player_one_bull_vote uuid references auth.users(id),
  player_two_bull_vote uuid references auth.users(id),
  visits jsonb not null default '[]'::jsonb check (jsonb_typeof(visits) = 'array'),
  previous_state jsonb,
  revision integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (player_one <> player_two),
  check (invited_by in (player_one, player_two)),
  check (
    (tournament_event_date is null and tournament_match_id is null and player_one_signup_id is null and player_two_signup_id is null)
    or (tournament_event_date is not null and tournament_match_id is not null and player_one_signup_id is not null and player_two_signup_id is not null)
  ),
  check (leg_starter in (player_one, player_two)),
  check (current_player in (player_one, player_two)),
  check (winner is null or winner in (player_one, player_two)),
  check (player_one_bull_vote is null or player_one_bull_vote in (player_one, player_two)),
  check (player_two_bull_vote is null or player_two_bull_vote in (player_one, player_two))
);

create unique index if not exists online_501_one_open_tournament_match
  on public.online_501_matches (tournament_event_date, tournament_match_id)
  where tournament_event_date is not null and status in ('pending', 'active', 'bull_off', 'awaiting_confirmation');

alter table public.online_501_matches enable row level security;
revoke all on public.online_501_matches from public, anon, authenticated;
grant select on public.online_501_matches to authenticated;

drop policy if exists "Players can read their online matches" on public.online_501_matches;
create policy "Players can read their online matches" on public.online_501_matches
  for select to authenticated
  using ((select auth.uid()) in (player_one, player_two));

create or replace function public.online_501_players()
returns table (user_id uuid, display_name text)
language sql stable security definer set search_path = ''
as $$
  select directory.user_id, directory.display_name
  from public.club_player_directory as directory
  where directory.user_id <> (select auth.uid())
  order by lower(directory.display_name), directory.user_id;
$$;
revoke all on function public.online_501_players() from public, anon;
grant execute on function public.online_501_players() to authenticated;

create or replace function public.online_501_player_colors()
returns table (user_id uuid, player_background text, player_text text)
language sql stable security definer set search_path = ''
as $$
  select distinct preferences.user_id, preferences.player_background, preferences.player_text
  from public.scoreboard_preferences as preferences
  join public.online_501_matches as game on preferences.user_id in (game.player_one, game.player_two)
  where (select auth.uid()) in (game.player_one, game.player_two)
    and preferences.player_background is not null and preferences.player_text is not null;
$$;
revoke all on function public.online_501_player_colors() from public, anon;
grant execute on function public.online_501_player_colors() to authenticated;

create table if not exists public.online_501_tournament_entries (
  signup_id text primary key references public.club_signups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_date date not null,
  player_name text not null,
  confirmed_at timestamptz not null default now()
);

alter table public.online_501_tournament_entries enable row level security;
revoke all on public.online_501_tournament_entries from public, anon, authenticated;

create or replace function public.online_501_invalidate_tournament_signup()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.signed_up_by is distinct from new.signed_up_by
    or old.event_date is distinct from new.event_date
    or old.player_name is distinct from new.player_name then
    delete from public.online_501_tournament_entries where signup_id = old.id;
  end if;
  return new;
end;
$$;
revoke all on function public.online_501_invalidate_tournament_signup() from public, anon, authenticated;
drop trigger if exists online_501_invalidate_tournament_signup on public.club_signups;
create trigger online_501_invalidate_tournament_signup
  after update of signed_up_by, event_date, player_name on public.club_signups
  for each row execute function public.online_501_invalidate_tournament_signup();

create or replace function public.online_501_confirm_tournament_signup(target_signup_id text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  signup public.club_signups;
begin
  if actor is null or target_signup_id is null then
    raise exception 'Innlogging og påmelding kreves.';
  end if;
  select * into signup from public.club_signups
    where id = target_signup_id and signed_up_by = actor for update;
  if not found then
    raise exception 'Du kan bare bekrefte din egen påmelding.';
  end if;
  insert into public.online_501_tournament_entries (signup_id, user_id, event_date, player_name)
    values (signup.id, actor, signup.event_date, signup.player_name)
  on conflict (signup_id) do update set
    user_id = excluded.user_id,
    event_date = excluded.event_date,
    player_name = excluded.player_name,
    confirmed_at = now();
end;
$$;
revoke all on function public.online_501_confirm_tournament_signup(text) from public, anon;
grant execute on function public.online_501_confirm_tournament_signup(text) to authenticated;

create or replace function public.online_501_my_tournament_signups()
returns table (signup_id text, event_date date, player_name text, confirmed boolean)
language sql stable security definer set search_path = ''
as $$
  select signup.id, signup.event_date, signup.player_name, entry.signup_id is not null
  from public.club_signups as signup
  left join public.online_501_tournament_entries as entry
    on entry.signup_id = signup.id and entry.user_id = signup.signed_up_by
    and entry.event_date = signup.event_date and entry.player_name = signup.player_name
  where signup.signed_up_by = (select auth.uid())
  order by signup.event_date desc, signup.id;
$$;
revoke all on function public.online_501_my_tournament_signups() from public, anon;
grant execute on function public.online_501_my_tournament_signups() to authenticated;

create or replace function public.online_501_tournament_candidates()
returns table (event_date date, match_id text, player_one_name text, player_two_name text, best_of_legs integer)
language sql stable security definer set search_path = ''
as $$
  select tournament.event_date, match.value ->> 'id',
    one.player_name, two.player_name, (match.value ->> 'bestOfLegs')::integer
  from public.club_tournaments as tournament
  cross join lateral jsonb_array_elements(tournament.matches) as match(value)
  join public.club_signups as one
    on one.id = match.value ->> 'playerOneSignupId' and one.event_date = tournament.event_date
  join public.club_signups as two
    on two.id = match.value ->> 'playerTwoSignupId' and two.event_date = tournament.event_date
  join public.online_501_tournament_entries as one_entry
    on one_entry.signup_id = one.id and one_entry.user_id = one.signed_up_by
    and one_entry.event_date = one.event_date and one_entry.player_name = one.player_name
  join public.online_501_tournament_entries as two_entry
    on two_entry.signup_id = two.id and two_entry.user_id = two.signed_up_by
    and two_entry.event_date = two.event_date and two_entry.player_name = two.player_name
  where (select auth.uid()) in (one_entry.user_id, two_entry.user_id)
    and one_entry.user_id <> two_entry.user_id
    and match.value ->> 'winnerSignupId' is null and not (match.value ? 'inProgress')
    and ((tournament.cup_round = 0 and match.value ->> 'phase' = 'pool')
      or (tournament.cup_round > 0 and match.value ->> 'phase' = 'cup'
        and (match.value ->> 'roundNumber')::integer = tournament.cup_round))
    and not exists (
      select 1 from public.online_501_matches as game
      where game.tournament_event_date = tournament.event_date
        and game.tournament_match_id = match.value ->> 'id'
        and game.status in ('pending', 'active', 'bull_off', 'awaiting_confirmation')
    )
  order by tournament.event_date desc, match.value ->> 'id';
$$;
revoke all on function public.online_501_tournament_candidates() from public, anon;
grant execute on function public.online_501_tournament_candidates() to authenticated;

create or replace function public.online_501_invite_tournament(target_event_date date, target_match_id text)
returns public.online_501_matches
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  tournament public.club_tournaments;
  tournament_match jsonb;
  one_signup public.club_signups;
  two_signup public.club_signups;
  result public.online_501_matches;
begin
  if actor is null or target_event_date is null or target_match_id is null then
    raise exception 'Innlogging og turneringskamp kreves.';
  end if;
  select * into tournament from public.club_tournaments where event_date = target_event_date for update;
  if not found or not exists (
    select 1 from public.online_501_tournament_candidates() as candidate
    where candidate.event_date = target_event_date and candidate.match_id = target_match_id
  ) then
    raise exception 'Turneringskampen er ikke tilgjengelig, eller begge har ikke bekreftet påmeldingen.';
  end if;
  select value into tournament_match from jsonb_array_elements(tournament.matches)
    where value ->> 'id' = target_match_id;
  select * into one_signup from public.club_signups where id = tournament_match ->> 'playerOneSignupId';
  select * into two_signup from public.club_signups where id = tournament_match ->> 'playerTwoSignupId';
  insert into public.online_501_matches (
    player_one, player_two, invited_by, player_one_name, player_two_name,
    best_of_legs, leg_starter, current_player, tournament_event_date, tournament_match_id,
    player_one_signup_id, player_two_signup_id
  ) values (
    one_signup.signed_up_by, two_signup.signed_up_by, actor, one_signup.player_name, two_signup.player_name,
    (tournament_match ->> 'bestOfLegs')::smallint, actor, actor, target_event_date, target_match_id,
    one_signup.id, two_signup.id
  ) returning * into result;
  return result;
end;
$$;
revoke all on function public.online_501_invite_tournament(date, text) from public, anon;
grant execute on function public.online_501_invite_tournament(date, text) to authenticated;

create or replace function public.online_501_guard_tournament()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  old_match jsonb;
  new_match jsonb;
  old_participant jsonb;
  new_participant jsonb;
  participant_id text;
begin
  if current_user = pg_catalog.pg_get_userbyid(
    (select relowner from pg_catalog.pg_class where oid = 'public.club_tournaments'::regclass)
  ) then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  for old_match in
    select value from jsonb_array_elements(old.matches)
    where value #>> '{inProgress,onlineMatchId}' is not null
  loop
    if tg_op = 'DELETE' then raise exception 'Turneringen har en pågående nettkamp.'; end if;
    select value into new_match from jsonb_array_elements(new.matches)
      where value ->> 'id' = old_match ->> 'id';
    if new_match is distinct from old_match then
      raise exception 'Nettkampen kan bare endres av spillerne i nettkampen.';
    end if;
    foreach participant_id in array array[old_match ->> 'playerOneSignupId', old_match ->> 'playerTwoSignupId'] loop
      select value into old_participant from jsonb_array_elements(old.participants) where value ->> 'signupId' = participant_id;
      select value into new_participant from jsonb_array_elements(new.participants) where value ->> 'signupId' = participant_id;
      if new_participant is distinct from old_participant then
        raise exception 'Deltakeren spiller en nettkamp.';
      end if;
    end loop;
  end loop;
  if tg_op = 'UPDATE' then
    for old_match in
      select value from jsonb_array_elements(old.matches)
      where value ->> 'onlineResultId' is not null
    loop
      select value into new_match from jsonb_array_elements(new.matches)
        where value ->> 'id' = old_match ->> 'id';
      if new_match ->> 'onlineResultId' is distinct from old_match ->> 'onlineResultId' then
        raise exception 'Turneringen er oppdatert med et nettresultat. Oppdater oversikten før du lagrer.';
      end if;
    end loop;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function public.online_501_guard_tournament() from public, anon, authenticated;
drop trigger if exists online_501_guard_tournament on public.club_tournaments;
create trigger online_501_guard_tournament before update or delete on public.club_tournaments
  for each row execute function public.online_501_guard_tournament();

create or replace function public.online_501_guard_signup()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (tg_op = 'DELETE' or old.signed_up_by is distinct from new.signed_up_by
      or old.event_date is distinct from new.event_date or old.player_name is distinct from new.player_name)
    and exists (
      select 1 from public.online_501_matches as game
      where old.id in (game.player_one_signup_id, game.player_two_signup_id)
        and game.status in ('active', 'bull_off', 'awaiting_confirmation')
    ) then
    raise exception 'Påmeldingen kan ikke endres mens en nettkamp pågår.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function public.online_501_guard_signup() from public, anon, authenticated;
drop trigger if exists online_501_guard_signup on public.club_signups;
create trigger online_501_guard_signup before update or delete on public.club_signups
  for each row execute function public.online_501_guard_signup();

create or replace function public.online_501_reserve_tournament(game public.online_501_matches)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  tournament public.club_tournaments;
  tournament_match jsonb;
  match_position integer;
  progress jsonb;
begin
  select * into tournament from public.club_tournaments where event_date = game.tournament_event_date for update;
  if not found then raise exception 'Turneringen finnes ikke lenger.'; end if;
  select value, (ordinality - 1)::integer into tournament_match, match_position
    from jsonb_array_elements(tournament.matches) with ordinality
    where value ->> 'id' = game.tournament_match_id;
  if tournament_match is null or tournament_match ? 'inProgress'
    or tournament_match ->> 'winnerSignupId' is not null
    or tournament_match ->> 'playerOneSignupId' is distinct from game.player_one_signup_id
    or tournament_match ->> 'playerTwoSignupId' is distinct from game.player_two_signup_id
    or (tournament_match ->> 'bestOfLegs')::integer <> game.best_of_legs
    or not ((tournament.cup_round = 0 and tournament_match ->> 'phase' = 'pool')
      or (tournament.cup_round > 0 and tournament_match ->> 'phase' = 'cup'
        and (tournament_match ->> 'roundNumber')::integer = tournament.cup_round)) then
    raise exception 'Turneringskampen er ikke lenger tilgjengelig.';
  end if;
  perform 1 from public.club_signups
    where id in (game.player_one_signup_id, game.player_two_signup_id) order by id for update;
  if (select count(*) from public.club_signups as signup
    join public.online_501_tournament_entries as entry
      on entry.signup_id = signup.id and entry.user_id = signup.signed_up_by
      and entry.player_name = signup.player_name and entry.event_date = signup.event_date
    where signup.event_date = game.tournament_event_date
      and ((signup.id = game.player_one_signup_id and signup.signed_up_by = game.player_one)
        or (signup.id = game.player_two_signup_id and signup.signed_up_by = game.player_two))) <> 2 then
    raise exception 'Begge spillerne må bekrefte sin egen påmelding på nytt.';
  end if;
  if (select count(*) from jsonb_array_elements(tournament.matches) as m(value) where value ? 'inProgress') >= 5 then
    raise exception 'Fem turneringskamper pågår allerede. Vent til en kamp er ferdig.';
  end if;
  if (select count(*) from jsonb_array_elements(tournament.participants) as p(value)
    where p.value ->> 'signupId' in (game.player_one_signup_id, game.player_two_signup_id)
      and coalesce(p.value ->> 'availability', 'ready') = 'ready') <> 2
    or exists (
      select 1 from jsonb_array_elements(tournament.matches) as m(value)
      where value ? 'inProgress' and (
        value ->> 'playerOneSignupId' in (game.player_one_signup_id, game.player_two_signup_id)
        or value ->> 'playerTwoSignupId' in (game.player_one_signup_id, game.player_two_signup_id)
        or (case when value -> 'inProgress' ? 'refereeSignupId'
          then value #>> '{inProgress,refereeSignupId}' else value ->> 'refereeSignupId' end)
          in (game.player_one_signup_id, game.player_two_signup_id)
      )
    ) then
    raise exception 'Begge spillerne må være klare og kan ikke spille eller dømme en annen kamp.';
  end if;
  progress := jsonb_build_object(
    'onlineMatchId', game.id, 'progressId', game.id, 'refereeSignupId', null,
    'players', jsonb_build_array(
      jsonb_build_object('id', game.player_one, 'name', game.player_one_name, 'score', 501, 'visits', '[]'::jsonb),
      jsonb_build_object('id', game.player_two, 'name', game.player_two_name, 'score', 501, 'visits', '[]'::jsonb)
    ),
    'activePlayer', case when game.current_player = game.player_one then 0 else 1 end,
    'legsWon', jsonb_build_object(game.player_one::text, 0, game.player_two::text, 0),
    'winnerId', null, 'matchWinnerId', null, 'legStarterIndex', case when game.leg_starter = game.player_one then 0 else 1 end,
    'gamePhase', 'playing', 'coinStarterIndex', null, 'bullWinnerId', '', 'previousState', null
  );
  update public.club_tournaments
    set matches = jsonb_set(matches, array[match_position::text, 'inProgress'], progress, true), updated_at = now()
    where event_date = game.tournament_event_date;
end;
$$;
revoke all on function public.online_501_reserve_tournament(public.online_501_matches) from public, anon, authenticated;

create or replace function public.online_501_invite(opponent uuid, match_format smallint)
returns public.online_501_matches
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  actor_name text;
  opponent_name text;
  result public.online_501_matches;
begin
  if actor is null or opponent is null or actor = opponent or match_format is null or match_format not in (3, 5, 7, 9) then
    raise exception 'Ugyldig spiller eller kampformat.';
  end if;
  select display_name into actor_name from public.club_player_directory where user_id = actor;
  select display_name into opponent_name from public.club_player_directory where user_id = opponent;
  if actor_name is null or opponent_name is null then
    raise exception 'Begge spillerne må ha bekreftede kontoer.';
  end if;
  insert into public.online_501_matches (
    player_one, player_two, invited_by, player_one_name, player_two_name, best_of_legs, leg_starter, current_player
  ) values (actor, opponent, actor, actor_name, opponent_name, match_format, actor, actor)
  returning * into result;
  return result;
end;
$$;
revoke all on function public.online_501_invite(uuid, smallint) from public, anon;
grant execute on function public.online_501_invite(uuid, smallint) to authenticated;

create or replace function public.online_501_respond(match_id uuid, accept_invitation boolean)
returns public.online_501_matches
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  result public.online_501_matches;
begin
  if actor is null or accept_invitation is null then
    raise exception 'Innlogging og svar kreves.';
  end if;
  select * into result from public.online_501_matches where id = match_id for update;
  if not found or actor not in (result.player_one, result.player_two)
    or actor = result.invited_by or result.status <> 'pending' then
    raise exception 'Invitasjonen finnes ikke eller er allerede besvart.';
  end if;
  if accept_invitation and result.tournament_event_date is not null then
    perform public.online_501_reserve_tournament(result);
  end if;
  update public.online_501_matches
  set status = case when accept_invitation then 'active' else 'declined' end,
      revision = revision + 1,
      updated_at = now()
  where id = match_id
  returning * into result;
  return result;
end;
$$;
revoke all on function public.online_501_respond(uuid, boolean) from public, anon;
grant execute on function public.online_501_respond(uuid, boolean) to authenticated;

create or replace function public.online_501_tournament_stats(game public.online_501_matches, player uuid, signup_id text)
returns jsonb
language sql immutable set search_path = ''
as $$
  with visits as (
    select item from jsonb_array_elements(game.visits) as v(item)
    where item ->> 'player' = player::text
  ), leg_darts as (
    select item ->> 'legNumber' as leg, sum((item ->> 'dartsThrown')::integer) as darts,
      bool_or((item ->> 'checkout')::boolean) as checked_out
    from visits group by item ->> 'legNumber'
  )
  select jsonb_build_object(
    'signupId', signup_id,
    'tons', count(*) filter (where not (item ->> 'bust')::boolean and (item ->> 'total')::integer >= 100),
    'oneEighties', count(*) filter (where not (item ->> 'bust')::boolean and (item ->> 'total')::integer = 180),
    'highestCheckout', coalesce(max((item ->> 'total')::integer) filter (where (item ->> 'checkout')::boolean), 0),
    'fastestCheckoutDarts', (select min(darts) from leg_darts where checked_out)
  ) from visits;
$$;
revoke all on function public.online_501_tournament_stats(public.online_501_matches, uuid, text) from public, anon, authenticated;

create or replace function public.online_501_sync_tournament(game public.online_501_matches)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  tournament public.club_tournaments;
  tournament_match jsonb;
  match_position integer;
  progress jsonb;
  one_visits jsonb;
  two_visits jsonb;
begin
  if game.tournament_event_date is null then return; end if;
  select * into tournament from public.club_tournaments where event_date = game.tournament_event_date for update;
  if not found then raise exception 'Turneringen finnes ikke lenger.'; end if;
  select value, (ordinality - 1)::integer into tournament_match, match_position
    from jsonb_array_elements(tournament.matches) with ordinality
    where value ->> 'id' = game.tournament_match_id;
  if tournament_match is null or tournament_match #>> '{inProgress,onlineMatchId}' is distinct from game.id::text
    or tournament_match ->> 'playerOneSignupId' is distinct from game.player_one_signup_id
    or tournament_match ->> 'playerTwoSignupId' is distinct from game.player_two_signup_id
    or tournament_match ->> 'winnerSignupId' is not null then
    raise exception 'Turneringskampen ble endret og kan ikke oppdateres automatisk.';
  end if;
  if game.status = 'cancelled' then
    tournament_match := tournament_match - 'inProgress';
  elsif game.status = 'finished' then
    if game.winner is null or game.winner not in (game.player_one, game.player_two) then
      raise exception 'Turneringskampens vinner mangler.';
    end if;
    tournament_match := (tournament_match - 'inProgress' - 'refereeSignupId' - 'courtNumber')
      || jsonb_build_object(
        'onlineResultId', game.id,
        'playerOneLegs', game.player_one_legs, 'playerTwoLegs', game.player_two_legs,
        'winnerSignupId', case when game.winner = game.player_one then game.player_one_signup_id else game.player_two_signup_id end,
        'playerStats', jsonb_build_array(
          public.online_501_tournament_stats(game, game.player_one, game.player_one_signup_id),
          public.online_501_tournament_stats(game, game.player_two, game.player_two_signup_id)
        )
      );
  else
    select coalesce(jsonb_agg(v.item || jsonb_build_object('darts', null) order by v.ordinality), '[]'::jsonb)
      into one_visits from jsonb_array_elements(game.visits) with ordinality as v(item, ordinality)
      where v.item ->> 'player' = game.player_one::text;
    select coalesce(jsonb_agg(v.item || jsonb_build_object('darts', null) order by v.ordinality), '[]'::jsonb)
      into two_visits from jsonb_array_elements(game.visits) with ordinality as v(item, ordinality)
      where v.item ->> 'player' = game.player_two::text;
    progress := tournament_match -> 'inProgress';
    progress := progress || jsonb_build_object(
      'players', jsonb_build_array(
        jsonb_build_object('id', game.player_one, 'name', game.player_one_name, 'score', game.player_one_score, 'visits', one_visits),
        jsonb_build_object('id', game.player_two, 'name', game.player_two_name, 'score', game.player_two_score, 'visits', two_visits)
      ),
      'activePlayer', case when game.current_player = game.player_one then 0 else 1 end,
      'legsWon', jsonb_build_object(game.player_one::text, game.player_one_legs, game.player_two::text, game.player_two_legs),
      'legStarterIndex', case when game.leg_starter = game.player_one then 0 else 1 end,
      'gamePhase', case when game.status = 'bull_off' then 'leg-bull-off' else 'playing' end
    );
    tournament_match := jsonb_set(tournament_match, '{inProgress}', progress, false);
  end if;
  update public.club_tournaments
    set matches = jsonb_set(matches, array[match_position::text], tournament_match, false), updated_at = now()
    where event_date = game.tournament_event_date;
end;
$$;
revoke all on function public.online_501_sync_tournament(public.online_501_matches) from public, anon, authenticated;

create or replace function public.online_501_visit_possible(total integer, darts integer)
returns boolean
language sql immutable set search_path = ''
as $$
  with dart_scores as (
    select 0 as score
    union select 25
    union select 50
    union select number * multiplier
    from generate_series(1, 20) as number
    cross join generate_series(1, 3) as multiplier
  )
  select case darts
    when 1 then exists (select 1 from dart_scores where score = total)
    when 2 then exists (
      select 1 from dart_scores as first cross join dart_scores as second
      where first.score + second.score = total
    )
    when 3 then exists (
      select 1 from dart_scores as first cross join dart_scores as second cross join dart_scores as third
      where first.score + second.score + third.score = total
    )
    else false
  end;
$$;
revoke all on function public.online_501_visit_possible(integer, integer) from public, anon, authenticated;

create or replace function public.online_501_checkout_possible(total integer, darts integer)
returns boolean
language sql immutable set search_path = ''
as $$
  with doubles as (
    select number * 2 as score from generate_series(1, 20) as number
    union select 50
  )
  select darts between 1 and 3 and exists (
    select 1 from doubles
    where (darts = 1 and score = total)
      or (darts > 1 and public.online_501_visit_possible(total - score, darts - 1))
  );
$$;
revoke all on function public.online_501_checkout_possible(integer, integer) from public, anon, authenticated;

create or replace function public.online_501_throw(
  match_id uuid,
  expected_revision integer,
  submission_id uuid,
  visit_total integer,
  darts_thrown integer,
  double_out boolean,
  declared_bust boolean
)
returns public.online_501_matches
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  game public.online_501_matches;
  score_before integer;
  score_after integer;
  darts_before integer;
  is_bust boolean;
  is_checkout boolean;
  next_starter uuid;
begin
  if actor is null or expected_revision is null or submission_id is null
    or visit_total is null or visit_total not between 0 and 180
    or darts_thrown is null or darts_thrown not between 1 and 3
    or double_out is null or declared_bust is null then
    raise exception 'Ugyldig tur.';
  end if;
  select * into game from public.online_501_matches where id = match_id for update;
  if not found or actor not in (game.player_one, game.player_two) then
    raise exception 'Kampen finnes ikke eller du er ikke med i den.';
  end if;
  if exists (select 1 from jsonb_array_elements(game.visits) as v(item)
    where v.item ->> 'submissionId' = submission_id::text and v.item ->> 'player' = actor::text) then
    return game;
  end if;
  if game.revision <> expected_revision then
    raise exception 'Kampen er oppdatert. Oppdater stillingen før du fører.';
  end if;
  if game.status <> 'active' or game.current_player <> actor then
    raise exception 'Det er ikke din tur.';
  end if;
  darts_before := case when actor = game.player_one then game.player_one_darts else game.player_two_darts end;
  if darts_before + darts_thrown > 42 then
    raise exception 'Du kan ikke kaste mer enn 42 piler i et legg.';
  end if;
  if not public.online_501_visit_possible(visit_total, darts_thrown) then
    raise exception 'Denne poengsummen er ikke mulig med valgt antall piler.';
  end if;
  score_before := case when actor = game.player_one then game.player_one_score else game.player_two_score end;
  score_after := score_before - visit_total;
  is_bust := declared_bust or score_after < 0 or score_after = 1 or (score_after = 0 and not double_out);
  is_checkout := not is_bust and score_after = 0 and double_out;
  if is_checkout and not public.online_501_checkout_possible(visit_total, darts_thrown) then
    raise exception 'Denne utgangen er ikke mulig med valgt antall piler.';
  end if;
  game.previous_state := jsonb_build_object(
    'playerOneScore', game.player_one_score, 'playerTwoScore', game.player_two_score,
    'playerOneLegs', game.player_one_legs, 'playerTwoLegs', game.player_two_legs,
    'playerOneDarts', game.player_one_darts, 'playerTwoDarts', game.player_two_darts,
    'legStarter', game.leg_starter, 'currentPlayer', game.current_player,
    'status', game.status, 'winner', game.winner, 'visits', game.visits
  );
  game.visits := game.visits || jsonb_build_array(jsonb_build_object(
    'submissionId', submission_id, 'player', actor, 'total', visit_total,
    'dartsThrown', darts_thrown, 'bust', is_bust, 'checkout', is_checkout,
    'legNumber', game.player_one_legs + game.player_two_legs + 1
  ));
  if actor = game.player_one then
    game.player_one_darts := game.player_one_darts + darts_thrown;
    if not is_bust then game.player_one_score := score_after; end if;
    if is_checkout then game.player_one_legs := game.player_one_legs + 1; end if;
  else
    game.player_two_darts := game.player_two_darts + darts_thrown;
    if not is_bust then game.player_two_score := score_after; end if;
    if is_checkout then game.player_two_legs := game.player_two_legs + 1; end if;
  end if;
  if is_checkout and greatest(game.player_one_legs, game.player_two_legs) >= game.best_of_legs / 2 + 1 then
    game.status := case when game.tournament_event_date is null then 'finished' else 'awaiting_confirmation' end;
    game.winner := actor;
  elsif is_checkout then
    next_starter := case when game.leg_starter = game.player_one then game.player_two else game.player_one end;
    game.leg_starter := next_starter;
    game.current_player := next_starter;
    game.player_one_score := 501;
    game.player_two_score := 501;
    game.player_one_darts := 0;
    game.player_two_darts := 0;
  else
    if game.player_one_darts >= 42 and game.player_two_darts >= 42 then
      game.status := 'bull_off';
    elsif actor = game.player_one and game.player_two_darts < 42 then
      game.current_player := game.player_two;
    elsif actor = game.player_two and game.player_one_darts < 42 then
      game.current_player := game.player_one;
    else
      game.current_player := actor;
    end if;
  end if;
  update public.online_501_matches set
    player_one_score = game.player_one_score, player_two_score = game.player_two_score,
    player_one_legs = game.player_one_legs, player_two_legs = game.player_two_legs,
    player_one_darts = game.player_one_darts, player_two_darts = game.player_two_darts,
    leg_starter = game.leg_starter, current_player = game.current_player, winner = game.winner,
    status = game.status, visits = game.visits, previous_state = game.previous_state,
    revision = revision + 1, updated_at = now()
  where id = match_id returning * into game;
  perform public.online_501_sync_tournament(game);
  return game;
end;
$$;
revoke all on function public.online_501_throw(uuid, integer, uuid, integer, integer, boolean, boolean) from public, anon;
grant execute on function public.online_501_throw(uuid, integer, uuid, integer, integer, boolean, boolean) to authenticated;

create or replace function public.online_501_undo(match_id uuid, expected_revision integer)
returns public.online_501_matches
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  game public.online_501_matches;
  previous jsonb;
begin
  if actor is null or expected_revision is null then raise exception 'Innlogging kreves.'; end if;
  select * into game from public.online_501_matches where id = match_id for update;
  if not found or actor not in (game.player_one, game.player_two) then
    raise exception 'Kampen finnes ikke eller du er ikke med i den.';
  end if;
  if game.revision <> expected_revision then
    raise exception 'Kampen er oppdatert. Oppdater stillingen før du angrer.';
  end if;
  if game.previous_state is null or game.player_one_bull_vote is not null or game.player_two_bull_vote is not null
    or game.visits -> -1 ->> 'player' is distinct from actor::text then
    raise exception 'Du kan bare angre din siste tur før motstanderen har ført.';
  end if;
  previous := game.previous_state;
  update public.online_501_matches set
    player_one_score = (previous ->> 'playerOneScore')::smallint,
    player_two_score = (previous ->> 'playerTwoScore')::smallint,
    player_one_legs = (previous ->> 'playerOneLegs')::smallint,
    player_two_legs = (previous ->> 'playerTwoLegs')::smallint,
    player_one_darts = (previous ->> 'playerOneDarts')::smallint,
    player_two_darts = (previous ->> 'playerTwoDarts')::smallint,
    leg_starter = (previous ->> 'legStarter')::uuid,
    current_player = (previous ->> 'currentPlayer')::uuid,
    status = previous ->> 'status',
    winner = (previous ->> 'winner')::uuid,
    visits = previous -> 'visits',
    previous_state = null,
    revision = revision + 1,
    updated_at = now()
  where id = match_id returning * into game;
  perform public.online_501_sync_tournament(game);
  return game;
end;
$$;
revoke all on function public.online_501_undo(uuid, integer) from public, anon;
grant execute on function public.online_501_undo(uuid, integer) to authenticated;

create or replace function public.online_501_bull_vote(match_id uuid, expected_revision integer, selected_winner uuid)
returns public.online_501_matches
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  game public.online_501_matches;
begin
  if actor is null or expected_revision is null or selected_winner is null then
    raise exception 'Innlogging og valg av vinner kreves.';
  end if;
  select * into game from public.online_501_matches where id = match_id for update;
  if not found or actor not in (game.player_one, game.player_two) then
    raise exception 'Kampen finnes ikke eller du er ikke med i den.';
  end if;
  if game.revision <> expected_revision then
    raise exception 'Kampen er oppdatert. Oppdater stillingen før du velger.';
  end if;
  if game.status <> 'bull_off' or selected_winner not in (game.player_one, game.player_two) then
    raise exception 'Ugyldig valg av vinner for bullkastet.';
  end if;
  if actor = game.player_one then game.player_one_bull_vote := selected_winner;
  else game.player_two_bull_vote := selected_winner; end if;
  if game.player_one_bull_vote = game.player_two_bull_vote then
    if selected_winner = game.player_one then game.player_one_legs := game.player_one_legs + 1;
    else game.player_two_legs := game.player_two_legs + 1; end if;
    if greatest(game.player_one_legs, game.player_two_legs) >= game.best_of_legs / 2 + 1 then
      game.status := case when game.tournament_event_date is null then 'finished' else 'awaiting_confirmation' end;
      game.winner := selected_winner;
    else
      game.status := 'active';
      game.leg_starter := case when game.leg_starter = game.player_one then game.player_two else game.player_one end;
      game.current_player := game.leg_starter;
      game.player_one_score := 501;
      game.player_two_score := 501;
      game.player_one_darts := 0;
      game.player_two_darts := 0;
    end if;
    game.previous_state := null;
    game.player_one_bull_vote := null;
    game.player_two_bull_vote := null;
  end if;
  update public.online_501_matches set
    status = game.status, winner = game.winner, leg_starter = game.leg_starter,
    current_player = game.current_player, player_one_score = game.player_one_score,
    player_two_score = game.player_two_score, player_one_legs = game.player_one_legs,
    player_two_legs = game.player_two_legs, player_one_darts = game.player_one_darts,
    player_two_darts = game.player_two_darts, player_one_bull_vote = game.player_one_bull_vote,
    player_two_bull_vote = game.player_two_bull_vote, previous_state = game.previous_state,
    revision = revision + 1, updated_at = now()
  where id = match_id returning * into game;
  perform public.online_501_sync_tournament(game);
  return game;
end;
$$;
revoke all on function public.online_501_bull_vote(uuid, integer, uuid) from public, anon;
grant execute on function public.online_501_bull_vote(uuid, integer, uuid) to authenticated;

create or replace function public.online_501_confirm_result(match_id uuid, expected_revision integer)
returns public.online_501_matches
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  game public.online_501_matches;
begin
  if actor is null or expected_revision is null then raise exception 'Innlogging kreves.'; end if;
  select * into game from public.online_501_matches where id = match_id for update;
  if not found or actor not in (game.player_one, game.player_two) then
    raise exception 'Kampen finnes ikke eller du er ikke med i den.';
  end if;
  if game.revision <> expected_revision then
    raise exception 'Kampen er oppdatert. Oppdater stillingen før du bekrefter.';
  end if;
  if game.tournament_event_date is null or game.status <> 'awaiting_confirmation'
    or game.winner is null or game.winner = actor then
    raise exception 'Bare motstanderen kan bekrefte sluttresultatet.';
  end if;
  update public.online_501_matches set status = 'finished', previous_state = null,
    revision = revision + 1, updated_at = now()
    where id = match_id returning * into game;
  perform public.online_501_sync_tournament(game);
  return game;
end;
$$;
revoke all on function public.online_501_confirm_result(uuid, integer) from public, anon;
grant execute on function public.online_501_confirm_result(uuid, integer) to authenticated;

create or replace function public.online_501_cancel(match_id uuid, expected_revision integer)
returns public.online_501_matches
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  game public.online_501_matches;
  was_pending boolean;
begin
  if actor is null or expected_revision is null then raise exception 'Innlogging kreves.'; end if;
  select * into game from public.online_501_matches where id = match_id for update;
  if not found or actor not in (game.player_one, game.player_two) then
    raise exception 'Kampen finnes ikke eller du er ikke med i den.';
  end if;
  if game.revision <> expected_revision then
    raise exception 'Kampen er oppdatert. Oppdater stillingen før du avbryter.';
  end if;
  if game.status not in ('pending', 'active', 'bull_off', 'awaiting_confirmation') then
    raise exception 'Kampen er allerede avsluttet.';
  end if;
  was_pending := game.status = 'pending';
  update public.online_501_matches set status = 'cancelled', previous_state = null,
    revision = revision + 1, updated_at = now()
    where id = match_id returning * into game;
  if not was_pending then perform public.online_501_sync_tournament(game); end if;
  return game;
end;
$$;
revoke all on function public.online_501_cancel(uuid, integer) from public, anon;
grant execute on function public.online_501_cancel(uuid, integer) to authenticated;
