-- Camera signalling is limited to the two participants in an active match.
drop policy if exists "Online match players receive camera signals" on realtime.messages;
create policy "Online match players receive camera signals"
  on realtime.messages for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and exists (
      select 1 from public.online_501_matches as game
      where (select realtime.topic()) = 'online-camera:' || game.id::text
        and (select auth.uid()) in (game.player_one, game.player_two)
        and game.status in ('active', 'bull_off', 'awaiting_confirmation')
    )
  );

drop policy if exists "Online match players send camera signals" on realtime.messages;
create policy "Online match players send camera signals"
  on realtime.messages for insert to authenticated
  with check (
    realtime.messages.extension = 'broadcast'
    and exists (
      select 1 from public.online_501_matches as game
      where (select realtime.topic()) = 'online-camera:' || game.id::text
        and (select auth.uid()) in (game.player_one, game.player_two)
        and game.status in ('active', 'bull_off', 'awaiting_confirmation')
    )
  );

-- Keep camera topics private even if other Realtime policies are added later.
drop policy if exists "Restrict online camera reads" on realtime.messages;
create policy "Restrict online camera reads"
  on realtime.messages as restrictive for select to authenticated
  using (
    (select realtime.topic()) not like 'online-camera:%'
    or (
      realtime.messages.extension = 'broadcast'
      and exists (
        select 1 from public.online_501_matches as game
        where (select realtime.topic()) = 'online-camera:' || game.id::text
          and (select auth.uid()) in (game.player_one, game.player_two)
          and game.status in ('active', 'bull_off', 'awaiting_confirmation')
      )
    )
  );

drop policy if exists "Restrict online camera writes" on realtime.messages;
create policy "Restrict online camera writes"
  on realtime.messages as restrictive for insert to authenticated
  with check (
    (select realtime.topic()) not like 'online-camera:%'
    or (
      realtime.messages.extension = 'broadcast'
      and exists (
        select 1 from public.online_501_matches as game
        where (select realtime.topic()) = 'online-camera:' || game.id::text
          and (select auth.uid()) in (game.player_one, game.player_two)
          and game.status in ('active', 'bull_off', 'awaiting_confirmation')
      )
    )
  );
