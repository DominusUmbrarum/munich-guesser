-- E-Ship Lernkarten: Lernstand pro Karte und Tagesstatistik. Nur Objekte mit dem Präfix flash_.
-- Liegt im selben Supabase-Projekt wie Gym-App und München Guessr (gleiche Accounts).

create table if not exists public.flash_card_states (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id    text not null,
  state      jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, card_id)
);

create table if not exists public.flash_daily (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day     date not null,
  reviews integer not null default 0 check (reviews >= 0),
  correct integer not null default 0 check (correct >= 0),
  primary key (user_id, day)
);

alter table public.flash_card_states enable row level security;
alter table public.flash_daily       enable row level security;

revoke all on public.flash_card_states, public.flash_daily from anon, authenticated;
grant select, insert, update, delete on public.flash_card_states, public.flash_daily to authenticated;

drop policy if exists flash_card_states_own on public.flash_card_states;
create policy flash_card_states_own on public.flash_card_states
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists flash_daily_own on public.flash_daily;
create policy flash_daily_own on public.flash_daily
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
