-- Install after schema.sql and online_501.sql.
-- These tournaments are independent of club evenings and their registrations.
create table if not exists public.online_tournaments (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 80),
  organizer_id uuid not null references auth.users(id),
  best_of_legs smallint not null check (best_of_legs in (3, 5, 7, 9)),
  starts_at timestamptz not null,
  status text not null default 'registration' check (status in ('registration', 'pool', 'cup', 'finished', 'cancelled')),
  cup_round integer not null default 0,
  winner_id uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.online_tournament_players (
  tournament_id uuid not null references public.online_tournaments(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  display_name text not null check (length(trim(display_name)) between 1 and 24),
  pool_number integer check (pool_number > 0),
  joined_at timestamptz not null default now(),
  primary key (tournament_id, user_id)
);

create table if not exists public.online_tournament_fixtures (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.online_tournaments(id) on delete cascade,
  phase text not null check (phase in ('pool', 'cup')),
  round_number integer not null,
  position integer not null,
  pool_number integer,
  player_one uuid not null,
  player_two uuid,
  winner uuid,
  player_one_legs integer,
  player_two_legs integer,
  walkover boolean not null default false,
  game_id uuid,
  foreign key (tournament_id, player_one) references public.online_tournament_players(tournament_id, user_id),
  foreign key (tournament_id, player_two) references public.online_tournament_players(tournament_id, user_id),
  check (player_two is null or player_one <> player_two),
  check (winner is null or winner = player_one or winner = player_two),
  check ((phase = 'pool' and pool_number is not null and round_number = 0 and player_two is not null)
    or (phase = 'cup' and pool_number is null and round_number > 0)),
  unique (tournament_id, phase, round_number, position)
);

alter table public.online_tournaments enable row level security;
alter table public.online_tournament_players enable row level security;
alter table public.online_tournament_fixtures enable row level security;
revoke all on public.online_tournaments, public.online_tournament_players, public.online_tournament_fixtures from public, anon, authenticated;
grant select on public.online_tournaments, public.online_tournament_players, public.online_tournament_fixtures to authenticated;

drop policy if exists "Members can view online tournaments" on public.online_tournaments;
create policy "Members can view online tournaments" on public.online_tournaments for select to authenticated using ((select auth.uid()) is not null);
drop policy if exists "Members can view online tournament players" on public.online_tournament_players;
create policy "Members can view online tournament players" on public.online_tournament_players for select to authenticated using ((select auth.uid()) is not null);
drop policy if exists "Members can view online tournament fixtures" on public.online_tournament_fixtures;
create policy "Members can view online tournament fixtures" on public.online_tournament_fixtures for select to authenticated using ((select auth.uid()) is not null);

alter table public.online_501_matches
  add column if not exists standalone_tournament_fixture_id uuid references public.online_tournament_fixtures(id);
create unique index if not exists online_501_one_open_standalone_fixture
  on public.online_501_matches (standalone_tournament_fixture_id)
  where standalone_tournament_fixture_id is not null and status in ('pending', 'active', 'bull_off', 'awaiting_confirmation');

create or replace function public.online_tournament_create(tournament_title text, tournament_start timestamptz, match_format smallint)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  tournament_id uuid;
begin
  if actor is null or not exists (select 1 from public.club_player_directory where user_id = actor) then
    raise exception 'Du må ha en bekreftet konto for å opprette en turnering.';
  end if;
  if tournament_title is null or length(trim(tournament_title)) not between 1 and 80
    or tournament_start is null or match_format not in (3, 5, 7, 9) or match_format is null then
    raise exception 'Oppgi navn, starttid og et gyldig kampformat.';
  end if;
  insert into public.online_tournaments (title, organizer_id, starts_at, best_of_legs)
  values (trim(tournament_title), actor, tournament_start, match_format) returning id into tournament_id;
  return tournament_id;
end;
$$;

create or replace function public.online_tournament_join(target_tournament uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  event public.online_tournaments;
  player_name text;
begin
  if actor is null then raise exception 'Du må logge inn for å melde deg på.'; end if;
  select * into event from public.online_tournaments where id = target_tournament for update;
  if not found or event.status <> 'registration' then raise exception 'Påmeldingen er stengt.'; end if;
  if exists (select 1 from public.online_tournament_players where tournament_id = event.id and user_id = actor) then
    raise exception 'Du er allerede påmeldt.';
  end if;
  if (select count(*) from public.online_tournament_players where tournament_id = event.id) >= 32 then
    raise exception 'Turneringen er full.';
  end if;
  select display_name into player_name from public.club_player_directory where user_id = actor;
  if player_name is null then raise exception 'En bekreftet konto med visningsnavn kreves.'; end if;
  insert into public.online_tournament_players (tournament_id, user_id, display_name) values (event.id, actor, player_name);
end;
$$;

create or replace function public.online_tournament_leave(target_tournament uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  event public.online_tournaments;
begin
  if actor is null then raise exception 'Du må logge inn.'; end if;
  select * into event from public.online_tournaments where id = target_tournament for update;
  if not found or event.status <> 'registration' then raise exception 'Påmeldingen er stengt.'; end if;
  delete from public.online_tournament_players where tournament_id = event.id and user_id = actor;
  if not found then raise exception 'Du er ikke påmeldt.'; end if;
end;
$$;

create or replace function public.online_tournament_cancel(target_tournament uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.online_tournaments set status = 'cancelled'
  where id = target_tournament and organizer_id = (select auth.uid()) and status = 'registration';
  if not found then raise exception 'Bare arrangøren kan avlyse før turneringen starter.'; end if;
end;
$$;

create or replace function public.online_tournament_start(target_tournament uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  event public.online_tournaments;
  player_count integer;
  pool_count integer;
begin
  select * into event from public.online_tournaments where id = target_tournament for update;
  if not found or event.organizer_id is distinct from (select auth.uid()) or event.status <> 'registration' then
    raise exception 'Bare arrangøren kan starte en åpen turnering.';
  end if;
  select count(*) into player_count from public.online_tournament_players where tournament_id = event.id;
  if player_count < 4 then raise exception 'Minst fire spillere må være påmeldt.'; end if;
  pool_count := (player_count + 3) / 4;
  with shuffled as (
    select user_id, row_number() over (order by random()) - 1 as number
    from public.online_tournament_players where tournament_id = event.id
  )
  update public.online_tournament_players p set pool_number = (shuffled.number % pool_count + 1)::integer
  from shuffled where p.tournament_id = event.id and p.user_id = shuffled.user_id;
  insert into public.online_tournament_fixtures (tournament_id, phase, round_number, position, pool_number, player_one, player_two)
  select event.id, 'pool', 0,
    (row_number() over (order by one.pool_number, one.user_id, two.user_id) - 1)::integer,
    one.pool_number, one.user_id, two.user_id
  from public.online_tournament_players one
  join public.online_tournament_players two
    on two.tournament_id = one.tournament_id and two.pool_number = one.pool_number and one.user_id < two.user_id
  where one.tournament_id = event.id;
  update public.online_tournaments set status = 'pool' where id = event.id;
end;
$$;

create or replace function public.online_tournament_standings(target_tournament uuid)
returns table (user_id uuid, display_name text, pool_number integer, wins integer, leg_difference integer, head_to_head_wins bigint, place bigint)
language sql stable security definer set search_path = ''
as $$
  with totals as (
    select p.user_id, p.display_name, p.pool_number,
      count(f.id) filter (where f.winner = p.user_id)::integer as wins,
      coalesce(sum(case when f.player_one = p.user_id then f.player_one_legs - f.player_two_legs
                        when f.player_two = p.user_id then f.player_two_legs - f.player_one_legs else 0 end), 0)::integer as leg_difference
    from public.online_tournament_players p
    left join public.online_tournament_fixtures f on f.tournament_id = p.tournament_id and f.phase = 'pool'
      and p.user_id in (f.player_one, f.player_two)
    where p.tournament_id = target_tournament and p.pool_number is not null and (select auth.uid()) is not null
    group by p.user_id, p.display_name, p.pool_number
  ), tied_results as (
    select t.*, (
      select count(*) from public.online_tournament_fixtures f
      join totals opponent on opponent.user_id = case when f.player_one = t.user_id then f.player_two else f.player_one end
        and opponent.pool_number = t.pool_number and opponent.wins = t.wins and opponent.leg_difference = t.leg_difference
      where f.tournament_id = target_tournament and f.phase = 'pool' and t.user_id in (f.player_one, f.player_two) and f.winner = t.user_id
    ) as head_to_head_wins
    from totals t
  )
  select t.*, row_number() over (partition by t.pool_number order by t.wins desc, t.leg_difference desc, t.head_to_head_wins desc, lower(t.display_name), t.user_id)
  from tied_results t;
$$;

-- Only server-side functions call this after the last result in a phase.
create or replace function public.online_tournament_advance(target_tournament uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  event public.online_tournaments;
  seeds uuid[];
  order_seeds integer[] := array[1, 2];
  next_order integer[];
  bracket_size integer := 2;
  seed integer;
  slot integer;
  first_player uuid;
  second_player uuid;
  player_count integer;
  round_count integer;
begin
  select * into event from public.online_tournaments where id = target_tournament for update;
  if not found then raise exception 'Turneringen finnes ikke.'; end if;
  if event.status = 'pool' then
    if exists (select 1 from public.online_tournament_fixtures where tournament_id = event.id and phase = 'pool' and winner is null) then return; end if;
    select count(*) into player_count from public.online_tournament_players where tournament_id = event.id;
    select array_agg(standing.user_id order by standing.place, standing.wins desc, standing.leg_difference desc, standing.pool_number, standing.user_id)
      into seeds from public.online_tournament_standings(event.id) standing where player_count < 16 or standing.place <= 2;
    if coalesce(array_length(seeds, 1), 0) < 2 then raise exception 'Kunne ikke finne spillere til cupen.'; end if;
    while bracket_size < array_length(seeds, 1) loop bracket_size := bracket_size * 2; end loop;
    while array_length(order_seeds, 1) < bracket_size loop
      next_order := array[]::integer[];
      foreach seed in array order_seeds loop
        next_order := array_append(next_order, seed);
        next_order := array_append(next_order, array_length(order_seeds, 1) * 2 + 1 - seed);
      end loop;
      order_seeds := next_order;
    end loop;
    for slot in 1..(bracket_size / 2) loop
      first_player := seeds[order_seeds[2 * slot - 1]];
      second_player := seeds[order_seeds[2 * slot]];
      if first_player is null then first_player := second_player; second_player := null; end if;
      insert into public.online_tournament_fixtures (tournament_id, phase, round_number, position, player_one, player_two, winner)
      values (event.id, 'cup', 1, slot - 1, first_player, second_player, case when second_player is null then first_player else null end);
    end loop;
    update public.online_tournaments set status = 'cup', cup_round = 1 where id = event.id;
  elsif event.status = 'cup' then
    if exists (select 1 from public.online_tournament_fixtures where tournament_id = event.id and phase = 'cup' and round_number = event.cup_round and winner is null) then return; end if;
    select count(*) into round_count from public.online_tournament_fixtures where tournament_id = event.id and phase = 'cup' and round_number = event.cup_round;
    if round_count = 1 then
      update public.online_tournaments set status = 'finished', winner_id = (
        select winner from public.online_tournament_fixtures where tournament_id = event.id and phase = 'cup' and round_number = event.cup_round
      ) where id = event.id;
    else
      select array_agg(f.winner order by random()) into seeds
      from public.online_tournament_fixtures f
      where f.tournament_id = event.id and f.phase = 'cup' and f.round_number = event.cup_round;
      for slot in 1..(array_length(seeds, 1) / 2) loop
        insert into public.online_tournament_fixtures (tournament_id, phase, round_number, position, player_one, player_two)
        values (event.id, 'cup', event.cup_round + 1, slot - 1, seeds[slot * 2 - 1], seeds[slot * 2]);
      end loop;
      update public.online_tournaments set cup_round = event.cup_round + 1 where id = event.id;
    end if;
  end if;
end;
$$;

create or replace function public.online_tournament_invite(target_fixture uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  fixture public.online_tournament_fixtures;
  event public.online_tournaments;
  one_name text;
  two_name text;
  created_game_id uuid;
begin
  if actor is null then raise exception 'Du må logge inn.'; end if;
  select * into fixture from public.online_tournament_fixtures where id = target_fixture;
  if not found or actor not in (fixture.player_one, fixture.player_two) then raise exception 'Du er ikke med i denne kampen.'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(fixture.player_one, fixture.player_two)::text, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(greatest(fixture.player_one, fixture.player_two)::text, 0));
  select * into event from public.online_tournaments where id = fixture.tournament_id for update;
  select * into fixture from public.online_tournament_fixtures where id = target_fixture for update;
  if fixture.winner is not null or fixture.game_id is not null or fixture.player_two is null
    or not ((event.status = 'pool' and fixture.phase = 'pool') or
      (event.status = 'cup' and fixture.phase = 'cup' and fixture.round_number = event.cup_round)) then
    raise exception 'Kampen er ikke lenger tilgjengelig.';
  end if;
  if exists (select 1 from public.online_501_matches where standalone_tournament_fixture_id is not null
    and status in ('pending', 'active', 'bull_off', 'awaiting_confirmation')
    and (player_one in (fixture.player_one, fixture.player_two) or player_two in (fixture.player_one, fixture.player_two))) then
    raise exception 'En av spillerne har allerede en åpen nettkamp eller invitasjon.';
  end if;
  select display_name into one_name from public.online_tournament_players where tournament_id = event.id and user_id = fixture.player_one;
  select display_name into two_name from public.online_tournament_players where tournament_id = event.id and user_id = fixture.player_two;
  insert into public.online_501_matches (player_one, player_two, invited_by, player_one_name, player_two_name,
    best_of_legs, leg_starter, current_player, standalone_tournament_fixture_id)
  values (fixture.player_one, fixture.player_two, actor, one_name, two_name, event.best_of_legs, actor, actor, fixture.id)
  returning id into created_game_id;
  update public.online_tournament_fixtures set game_id = created_game_id where id = fixture.id;
  return created_game_id;
end;
$$;

create or replace function public.online_tournament_walkover(target_fixture uuid, selected_winner uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  event public.online_tournaments;
  fixture public.online_tournament_fixtures;
  game public.online_501_matches;
  original_game_id uuid;
  required_legs integer;
begin
  select * into fixture from public.online_tournament_fixtures where id = target_fixture;
  if not found then raise exception 'Kampen finnes ikke.'; end if;
  select * into event from public.online_tournaments where id = fixture.tournament_id;
  if event.organizer_id is distinct from (select auth.uid()) then
    raise exception 'Bare arrangøren kan gi walkover.';
  end if;
  original_game_id := fixture.game_id;
  if original_game_id is not null then
    select * into game from public.online_501_matches where id = original_game_id for update;
    if not found then raise exception 'Nettkampen finnes ikke.'; end if;
  end if;
  select * into event from public.online_tournaments where id = fixture.tournament_id for update;
  select * into fixture from public.online_tournament_fixtures where id = target_fixture for update;
  if event.organizer_id is distinct from (select auth.uid()) or fixture.winner is not null
    or fixture.game_id is distinct from original_game_id
    or selected_winner is null or selected_winner not in (fixture.player_one, fixture.player_two)
    or not ((event.status = 'pool' and fixture.phase = 'pool') or
      (event.status = 'cup' and fixture.phase = 'cup' and fixture.round_number = event.cup_round)) then
    raise exception 'Walkover er ikke tilgjengelig. Oppdater turneringen og prøv igjen.';
  end if;
  if original_game_id is not null then
    if game.standalone_tournament_fixture_id is distinct from fixture.id
      or game.status not in ('pending', 'active', 'bull_off', 'awaiting_confirmation') then
      raise exception 'Nettkampen er allerede avsluttet. Oppdater turneringen.';
    end if;
    update public.online_501_matches set status = 'cancelled', previous_state = null,
      revision = revision + 1, updated_at = now() where id = game.id;
  end if;
  required_legs := event.best_of_legs / 2 + 1;
  update public.online_tournament_fixtures set winner = selected_winner, walkover = true,
    player_one_legs = case when player_one = selected_winner then required_legs else 0 end,
    player_two_legs = case when player_two = selected_winner then required_legs else 0 end
  where id = fixture.id;
  perform public.online_tournament_advance(event.id);
end;
$$;

create or replace function public.online_tournament_game_before_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.standalone_tournament_fixture_id is not null and new.status = 'finished'
    and old.status in ('active', 'bull_off') then
    new.status := 'awaiting_confirmation';
  end if;
  return new;
end;
$$;

create or replace function public.online_tournament_game_after_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  fixture public.online_tournament_fixtures;
begin
  if new.standalone_tournament_fixture_id is null or old.status = new.status then return new; end if;
  select * into fixture from public.online_tournament_fixtures where id = new.standalone_tournament_fixture_id;
  if not found then raise exception 'Turneringskampen finnes ikke.'; end if;
  perform 1 from public.online_tournaments where id = fixture.tournament_id for update;
  if new.status in ('cancelled', 'declined') then
    update public.online_tournament_fixtures set game_id = null
    where id = new.standalone_tournament_fixture_id and game_id = new.id and winner is null;
  elsif new.status = 'finished' then
    update public.online_tournament_fixtures
      set winner = new.winner, player_one_legs = new.player_one_legs, player_two_legs = new.player_two_legs
    where id = new.standalone_tournament_fixture_id and game_id = new.id and winner is null
    returning * into fixture;
    if not found then raise exception 'Turneringskampen kunne ikke oppdateres.'; end if;
    perform public.online_tournament_advance(fixture.tournament_id);
  end if;
  return new;
end;
$$;

drop trigger if exists online_tournament_game_before_update on public.online_501_matches;
create trigger online_tournament_game_before_update before update on public.online_501_matches
  for each row execute function public.online_tournament_game_before_update();
drop trigger if exists online_tournament_game_after_update on public.online_501_matches;
create trigger online_tournament_game_after_update after update on public.online_501_matches
  for each row execute function public.online_tournament_game_after_update();

create or replace function public.online_tournament_confirm_result(match_id uuid, expected_revision integer)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  game public.online_501_matches;
  actor uuid := (select auth.uid());
begin
  select * into game from public.online_501_matches where id = match_id for update;
  if not found or actor is null or actor not in (game.player_one, game.player_two)
    or game.standalone_tournament_fixture_id is null or game.status <> 'awaiting_confirmation'
    or game.winner is null or game.winner = actor or expected_revision is distinct from game.revision then
    raise exception 'Bare motstanderen kan bekrefte et oppdatert sluttresultat.';
  end if;
  update public.online_501_matches set status = 'finished', previous_state = null,
    revision = revision + 1, updated_at = now() where id = game.id;
end;
$$;

revoke all on function public.online_tournament_create(text, timestamptz, smallint), public.online_tournament_join(uuid),
  public.online_tournament_leave(uuid), public.online_tournament_cancel(uuid), public.online_tournament_start(uuid),
  public.online_tournament_invite(uuid), public.online_tournament_walkover(uuid, uuid),
  public.online_tournament_confirm_result(uuid, integer), public.online_tournament_standings(uuid) from public, anon;
grant execute on function public.online_tournament_create(text, timestamptz, smallint), public.online_tournament_join(uuid),
  public.online_tournament_leave(uuid), public.online_tournament_cancel(uuid), public.online_tournament_start(uuid),
  public.online_tournament_invite(uuid), public.online_tournament_walkover(uuid, uuid),
  public.online_tournament_confirm_result(uuid, integer), public.online_tournament_standings(uuid) to authenticated;
revoke all on function public.online_tournament_advance(uuid), public.online_tournament_game_before_update(),
  public.online_tournament_game_after_update() from public, anon, authenticated;
