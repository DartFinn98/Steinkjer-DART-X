-- Hiding a completed match affects only the requesting player's list.
create table if not exists public.online_501_hidden_matches (
  user_id uuid not null references auth.users(id) on delete cascade,
  match_id uuid not null references public.online_501_matches(id) on delete cascade,
  primary key (user_id, match_id)
);

alter table public.online_501_hidden_matches enable row level security;
revoke all on public.online_501_hidden_matches from public, anon, authenticated;
grant select on public.online_501_hidden_matches to authenticated;

drop policy if exists "Players can read their hidden matches" on public.online_501_hidden_matches;
create policy "Players can read their hidden matches" on public.online_501_hidden_matches
  for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.online_501_hide_match(target_match_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  game public.online_501_matches;
begin
  if actor is null then
    raise exception 'Du må være innlogget.';
  end if;
  select * into game from public.online_501_matches where id = target_match_id for update;
  if not found or actor not in (game.player_one, game.player_two) then
    raise exception 'Kampen finnes ikke eller du er ikke med i den.';
  end if;
  if game.status not in ('finished', 'cancelled', 'declined') then
    raise exception 'Bare avsluttede kamper kan fjernes fra listen.';
  end if;
  insert into public.online_501_hidden_matches (user_id, match_id)
    values (actor, game.id)
    on conflict (user_id, match_id) do nothing;
end;
$$;
revoke all on function public.online_501_hide_match(uuid) from public, anon;
grant execute on function public.online_501_hide_match(uuid) to authenticated;
