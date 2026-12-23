-- Run against an isolated test project after installing online_501_hidden.sql.
begin;

insert into auth.users (id) values
  ('a1000000-0000-0000-0000-000000000001'),
  ('a1000000-0000-0000-0000-000000000002'),
  ('a1000000-0000-0000-0000-000000000003');

insert into public.online_501_matches (
  id, player_one, player_two, invited_by, player_one_name, player_two_name,
  best_of_legs, leg_starter, current_player, status
) values
  ('b1000000-0000-0000-0000-000000000001',
   'a1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000002',
   'a1000000-0000-0000-0000-000000000001', 'Test en', 'Test to', 3,
   'a1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'finished'),
  ('b1000000-0000-0000-0000-000000000002',
   'a1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000002',
   'a1000000-0000-0000-0000-000000000001', 'Test en', 'Test to', 3,
   'a1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'active'),
  ('b1000000-0000-0000-0000-000000000003',
   'a1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000002',
   'a1000000-0000-0000-0000-000000000001', 'Test en', 'Test to', 3,
   'a1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'cancelled'),
  ('b1000000-0000-0000-0000-000000000004',
   'a1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000002',
   'a1000000-0000-0000-0000-000000000001', 'Test en', 'Test to', 3,
   'a1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'declined');

set local role authenticated;
do $$
declare
  rejected boolean := false;
begin
  perform set_config('request.jwt.claim.sub', 'a1000000-0000-0000-0000-000000000001', true);
  begin
    perform public.online_501_hide_match('b1000000-0000-0000-0000-000000000002');
  exception when raise_exception then
    if sqlerrm <> 'Bare avsluttede kamper kan fjernes fra listen.' then raise; end if;
    rejected := true;
  end;
  if not rejected then raise exception 'Active match could be hidden'; end if;

  perform public.online_501_hide_match('b1000000-0000-0000-0000-000000000001');
  perform public.online_501_hide_match('b1000000-0000-0000-0000-000000000001');
  perform public.online_501_hide_match('b1000000-0000-0000-0000-000000000003');
  perform public.online_501_hide_match('b1000000-0000-0000-0000-000000000004');
  if (select count(*) from public.online_501_hidden_matches) <> 3 then
    raise exception 'Completed matches were not stored idempotently';
  end if;
  if not exists (select 1 from public.online_501_matches where id = 'b1000000-0000-0000-0000-000000000001') then
    raise exception 'The underlying match was deleted';
  end if;

  perform set_config('request.jwt.claim.sub', 'a1000000-0000-0000-0000-000000000002', true);
  if exists (select 1 from public.online_501_hidden_matches) then
    raise exception 'Opponent can see another player''s hidden matches';
  end if;
  if not exists (select 1 from public.online_501_matches where id = 'b1000000-0000-0000-0000-000000000001') then
    raise exception 'Opponent cannot see the match';
  end if;
  rejected := false;
  begin
    insert into public.online_501_hidden_matches (user_id, match_id)
      values ('a1000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000002');
  exception when insufficient_privilege then
    rejected := true;
  end;
  if not rejected then raise exception 'Player can bypass hiding rules'; end if;

  perform set_config('request.jwt.claim.sub', 'a1000000-0000-0000-0000-000000000003', true);
  rejected := false;
  begin
    perform public.online_501_hide_match('b1000000-0000-0000-0000-000000000001');
  exception when raise_exception then
    if sqlerrm <> 'Kampen finnes ikke eller du er ikke med i den.' then raise; end if;
    rejected := true;
  end;
  if not rejected then raise exception 'Nonparticipant could hide a match'; end if;
end;
$$;
rollback;
