-- Install after schema.sql. The cron job removes messages older than seven days.
create extension if not exists pg_cron with schema pg_catalog;

create table if not exists public.site_chat_messages (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (length(trim(display_name)) between 1 and 24),
  message text not null check (length(trim(message)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists site_chat_messages_created_at_idx on public.site_chat_messages (created_at desc);

alter table public.site_chat_messages enable row level security;
revoke all on public.site_chat_messages from public, anon, authenticated;
grant select on public.site_chat_messages to anon, authenticated;
grant delete on public.site_chat_messages to authenticated;

drop policy if exists "Anyone can read recent chat messages" on public.site_chat_messages;
create policy "Anyone can read recent chat messages" on public.site_chat_messages
  for select to anon, authenticated using (created_at > now() - interval '7 days');

drop policy if exists "Club admins can delete chat messages" on public.site_chat_messages;
create policy "Club admins can delete chat messages" on public.site_chat_messages
  for delete to authenticated using ((select public.is_club_admin()));

create or replace function public.send_site_chat_message(sender_name text, message_text text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(1279350612, 1);
  if (select count(*) from public.site_chat_messages where created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Chatten er midlertidig full. Prøv igjen litt senere.' using errcode = 'P0001';
  end if;
  insert into public.site_chat_messages (display_name, message)
  values (trim(sender_name), trim(message_text));
end;
$$;

revoke all on function public.send_site_chat_message(text, text) from public;
grant execute on function public.send_site_chat_message(text, text) to anon, authenticated;

select cron.schedule(
  'site-chat-cleanup',
  '* * * * *',
  $job$delete from public.site_chat_messages where created_at <= now() - interval '7 days'$job$
);
