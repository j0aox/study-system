-- Evolui a agenda-base sem recriar a tabela nem perder eventos existentes.
alter table public.events
  add column if not exists subject_id uuid,
  add column if not exists end_time time,
  add column if not exists color text not null default '#3b5bdb',
  add column if not exists notes text not null default '';

alter table public.events drop constraint if exists events_type_check;
alter table public.events drop constraint if exists events_subject_id_fkey;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='events_subject_user_fkey'
      and conrelid='public.events'::regclass
  ) then
    alter table public.events
      add constraint events_subject_user_fkey
      foreign key (subject_id,user_id)
      references public.subjects(id,user_id)
      on delete set null (subject_id);
  end if;
end $$;

create index if not exists events_date_idx on public.events(user_id,date);
alter table public.events enable row level security;
drop policy if exists owner on public.events;
create policy owner on public.events for all to authenticated
  using (user_id = auth.uid() and public.is_authorized())
  with check (user_id = auth.uid() and public.is_authorized());
revoke all on public.events from anon;
grant select,insert,update,delete on public.events to authenticated,service_role;
