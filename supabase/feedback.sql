-- Install after schema.sql. Feedback is public to submit but private to club admins.
create table if not exists public.site_feedback (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('suggestion', 'problem')),
  message text not null check (length(trim(message)) between 10 and 2000),
  contact text check (contact is null or length(trim(contact)) between 1 and 120),
  created_at timestamptz not null default now()
);

alter table public.site_feedback enable row level security;
revoke all on public.site_feedback from public, anon, authenticated;
grant select, delete on public.site_feedback to authenticated;

drop policy if exists "Club admins can read feedback" on public.site_feedback;
create policy "Club admins can read feedback" on public.site_feedback
  for select to authenticated using ((select public.is_club_admin()));

drop policy if exists "Club admins can delete feedback" on public.site_feedback;
create policy "Club admins can delete feedback" on public.site_feedback
  for delete to authenticated using ((select public.is_club_admin()));

create or replace function public.submit_feedback(feedback_category text, feedback_message text, feedback_contact text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.site_feedback (category, message, contact)
  values (feedback_category, trim(feedback_message), nullif(trim(feedback_contact), ''));
end;
$$;

revoke all on function public.submit_feedback(text, text, text) from public;
grant execute on function public.submit_feedback(text, text, text) to anon, authenticated;
