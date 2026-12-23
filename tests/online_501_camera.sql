-- Run only against an isolated Supabase test project.
begin;
-- Copy the installed policy expressions to a fixture table; some test projects
-- do not have a writable Realtime messages partition until Realtime starts.
create table public.online_camera_test_messages (
  topic text not null, extension text not null, event text, private boolean, skip_broadcast boolean
);
alter table public.online_camera_test_messages enable row level security;
grant select, insert on public.online_camera_test_messages to authenticated;
do $$
declare policy_row record;
  policy_count integer := 0;
begin
  for policy_row in
    select * from pg_policies where schemaname = 'realtime' and tablename = 'messages'
      and policyname in ('Online match players receive camera signals', 'Online match players send camera signals',
        'Restrict online camera reads', 'Restrict online camera writes')
  loop
    execute format('create policy %I on public.online_camera_test_messages as %s for %s to authenticated %s (%s)',
      policy_row.policyname, policy_row.permissive, policy_row.cmd,
      case when policy_row.cmd = 'SELECT' then 'using' else 'with check' end,
      coalesce(policy_row.qual, policy_row.with_check));
    policy_count := policy_count + 1;
  end loop;
  if policy_count <> 4 then raise exception 'Missing camera policies'; end if;
end $$;
insert into auth.users (id) values
  ('a0000000-0000-0000-0000-000000000021'),
  ('a0000000-0000-0000-0000-000000000022'),
  ('a0000000-0000-0000-0000-000000000023');
insert into public.online_501_matches (
  id, player_one, player_two, invited_by, player_one_name, player_two_name,
  best_of_legs, leg_starter, current_player, status
) values (
  'b0000000-0000-0000-0000-000000000021',
  'a0000000-0000-0000-0000-000000000021', 'a0000000-0000-0000-0000-000000000022',
  'a0000000-0000-0000-0000-000000000021', 'Test en', 'Test to', 3,
  'a0000000-0000-0000-0000-000000000021', 'a0000000-0000-0000-0000-000000000021', 'active'
);

-- A permissive future policy must not open camera topics to outsiders.
create policy "Test broad realtime reads" on public.online_camera_test_messages for select to authenticated using (true);
create policy "Test broad realtime writes" on public.online_camera_test_messages for insert to authenticated with check (true);
set local role authenticated;
select set_config('realtime.topic', 'online-camera:b0000000-0000-0000-0000-000000000021', true);
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000021', true);
insert into public.online_camera_test_messages (topic, extension, event, private, skip_broadcast)
  values ('online-camera:b0000000-0000-0000-0000-000000000021', 'broadcast', 'camera', true, true);
do $$ begin
  if (select count(*) from public.online_camera_test_messages where topic = 'online-camera:b0000000-0000-0000-0000-000000000021') <> 1 then
    raise exception 'First player cannot read camera signals';
  end if;
end $$;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000022', true);
do $$ begin
  if (select count(*) from public.online_camera_test_messages where topic = 'online-camera:b0000000-0000-0000-0000-000000000021') <> 1 then
    raise exception 'Second player cannot read camera signals';
  end if;
end $$;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000023', true);
do $$ begin
  if exists (select 1 from public.online_camera_test_messages where topic = 'online-camera:b0000000-0000-0000-0000-000000000021') then
    raise exception 'Outsider can read camera signals';
  end if;
  begin
    insert into public.online_camera_test_messages (topic, extension, event, private, skip_broadcast)
      values ('online-camera:b0000000-0000-0000-0000-000000000021', 'broadcast', 'camera', true, true);
    raise exception 'Outsider can send camera signals';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
update public.online_501_matches set status = 'finished' where id = 'b0000000-0000-0000-0000-000000000021';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000021', true);
do $$ begin
  if exists (select 1 from public.online_camera_test_messages where topic = 'online-camera:b0000000-0000-0000-0000-000000000021') then
    raise exception 'Finished match can read camera signals';
  end if;
end $$;
rollback;
