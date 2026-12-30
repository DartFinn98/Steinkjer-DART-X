-- Run against an isolated test project after installing supabase/feedback.sql.
-- All synthetic accounts and messages are rolled back.
begin;

insert into auth.users (id) values
  ('a0000000-0000-0000-0000-000000000091'),
  ('a0000000-0000-0000-0000-000000000092');
insert into public.club_admins (user_id) values ('a0000000-0000-0000-0000-000000000091');

set local role anon;
select public.submit_feedback('suggestion', 'En god testmelding', null);
do $$
begin
  begin
    perform count(*) from public.site_feedback;
    raise exception 'Anonymous users can read feedback';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.submit_feedback('problem', 'kort', null);
    raise exception 'Invalid feedback was accepted';
  exception when check_violation then null;
  end;
end;
$$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000092', true);
do $$
begin
  if exists (select 1 from public.site_feedback where message = 'En god testmelding') then
    raise exception 'Non-admin can read feedback';
  end if;
  delete from public.site_feedback where message = 'En god testmelding';
  if found then raise exception 'Non-admin can delete feedback'; end if;
end;
$$;
select public.submit_feedback('problem', 'En annen testmelding', 'Testperson');

select set_config('request.jwt.claim.sub', 'a0000000-0000-0000-0000-000000000091', true);
do $$
begin
  if (select count(*) from public.site_feedback where message in ('En god testmelding', 'En annen testmelding')) <> 2 then
    raise exception 'Admin cannot read feedback';
  end if;
  delete from public.site_feedback where message in ('En god testmelding', 'En annen testmelding');
  if (select count(*) from public.site_feedback where message in ('En god testmelding', 'En annen testmelding')) <> 0 then
    raise exception 'Admin cannot delete feedback';
  end if;
end;
$$;
rollback;
