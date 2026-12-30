-- Run against an isolated test project after installing supabase/club_chat.sql.
-- All synthetic accounts and messages are rolled back.
begin;
insert into auth.users (id) values
  ('a0000000-0000-0000-0000-000000000093'),
  ('a0000000-0000-0000-0000-000000000094');
insert into public.club_admins (user_id) values ('a0000000-0000-0000-0000-000000000093');
insert into public.site_chat_messages (id, display_name, message, created_at) values
  ('b0000000-0000-0000-0000-000000000093', 'Test', 'Utløpt testmelding', now() - interval '8 days');

set local role anon;
select public.send_site_chat_message('Testgjest', 'Hei fra test');
do $$
begin
  if not exists (select 1 from public.site_chat_messages where display_name = 'Testgjest' and message = 'Hei fra test') then
    raise exception 'Anonymous users cannot read recent messages';
  end if;
  if exists (select 1 from public.site_chat_messages where id = 'b0000000-0000-0000-0000-000000000093') then
    raise exception 'Expired message is visible';
  end if;
  begin
    delete from public.site_chat_messages where display_name = 'Testgjest';
    raise exception 'Anonymous users can delete messages';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.send_site_chat_message('', 'Hei');
    raise exception 'Invalid message was accepted';
  exception when check_violation then null;
  end;
end;
$$;

do $$
declare
  initial_count integer;
  accepted integer := 0;
  rejected boolean := false;
  i integer;
begin
  select count(*) into initial_count from public.site_chat_messages where created_at > now() - interval '1 minute';
  for i in 1..21 loop
    begin
      perform public.send_site_chat_message('Begrensningstest', 'Test');
      accepted := accepted + 1;
    exception when raise_exception then
      rejected := true;
      exit;
    end;
  end loop;
  if not rejected or accepted <> greatest(0, 20 - initial_count) then
    raise exception 'Unexpected chat rate limit';
  end if;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000094', true);
do $$
begin
  delete from public.site_chat_messages where display_name = 'Testgjest';
  if found then raise exception 'Non-admin can delete messages'; end if;
end;
$$;

select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000093', true);
do $$
begin
  delete from public.site_chat_messages where display_name = 'Testgjest' and message = 'Hei fra test';
  if not found then raise exception 'Admin cannot delete messages'; end if;
end;
$$;
rollback;
