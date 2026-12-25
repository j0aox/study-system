create table public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (length(trim(title)) > 0),
  type text not null default 'Estudo',
  subject_id uuid references public.subjects on delete set null,
  date date not null,
  start_time time,
  end_time time,
  color text not null default '#3b5bdb',
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index events_date_idx on public.events (user_id, date);
alter table public.events enable row level security;
create policy owner on public.events for all to authenticated
  using (user_id = auth.uid() and public.is_authorized())
  with check (user_id = auth.uid() and public.is_authorized());
revoke all on public.events from anon;
grant select, insert, update, delete on public.events to authenticated, service_role;
