-- Agenda pessoal: cada compromisso pertence exclusivamente à conta autorizada.
create table public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (length(trim(title)) between 1 and 180),
  date date not null,
  start_time time,
  type text not null default 'Estudo'
    check (type in ('Estudo', 'Revisão', 'Prova', 'Leitura')),
  created_at timestamptz not null default now()
);

create index events_user_date_idx
  on public.events (user_id, date, start_time);

alter table public.events enable row level security;

create policy owner on public.events
  for all to authenticated
  using (user_id = auth.uid() and public.is_authorized())
  with check (user_id = auth.uid() and public.is_authorized());

revoke all on public.events from anon;
grant select, insert, update, delete on public.events to authenticated, service_role;
