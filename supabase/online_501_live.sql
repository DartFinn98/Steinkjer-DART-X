-- Public live scores expose no account identifiers, invitations or visit history.
create or replace function public.online_501_live_matches()
returns table (
  match_id uuid,
  player_one_name text,
  player_two_name text,
  player_one_score smallint,
  player_two_score smallint,
  player_one_legs smallint,
  player_two_legs smallint,
  best_of_legs smallint,
  leg_number integer,
  active_index integer,
  finished boolean,
  bull_off boolean,
  player_one_average numeric,
  player_two_average numeric,
  player_one_last_visit text,
  player_two_last_visit text
)
language sql stable security definer set search_path = ''
as $$
  select game.id, game.player_one_name, game.player_two_name,
    game.player_one_score, game.player_two_score, game.player_one_legs, game.player_two_legs,
    game.best_of_legs,
    (game.player_one_legs + game.player_two_legs + case when game.status = 'awaiting_confirmation' then 0 else 1 end)::integer,
    case when game.status <> 'active' then -1 when game.current_player = game.player_one then 0 else 1 end,
    game.status = 'awaiting_confirmation',
    game.status = 'bull_off',
    one_stats.average, two_stats.average, one_stats.last_visit, two_stats.last_visit
  from public.online_501_matches as game
  cross join lateral (
    select coalesce(3 * sum(case when (v.item ->> 'bust')::boolean then 0 else (v.item ->> 'total')::integer end)::numeric
      / nullif(sum((v.item ->> 'dartsThrown')::integer), 0), 0) as average,
      (array_agg(case when (v.item ->> 'bust')::boolean then 'BUST' else v.item ->> 'total' end order by v.ordinality desc))[1] as last_visit
    from jsonb_array_elements(game.visits) with ordinality as v(item, ordinality)
    where v.item ->> 'player' = game.player_one::text
  ) as one_stats
  cross join lateral (
    select coalesce(3 * sum(case when (v.item ->> 'bust')::boolean then 0 else (v.item ->> 'total')::integer end)::numeric
      / nullif(sum((v.item ->> 'dartsThrown')::integer), 0), 0) as average,
      (array_agg(case when (v.item ->> 'bust')::boolean then 'BUST' else v.item ->> 'total' end order by v.ordinality desc))[1] as last_visit
    from jsonb_array_elements(game.visits) with ordinality as v(item, ordinality)
    where v.item ->> 'player' = game.player_two::text
  ) as two_stats
  where game.status in ('active', 'bull_off', 'awaiting_confirmation')
  order by game.updated_at desc, game.id;
$$;

revoke all on function public.online_501_live_matches() from public;
grant execute on function public.online_501_live_matches() to anon, authenticated;
