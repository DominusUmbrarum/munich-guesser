-- E-Ship Lernkarten: persönlicher Lernplan (Prüfungstag, Modus, Lerntage). Nur Objekte mit dem Präfix flash_.
-- Rein additiv: berührt flash_card_states / flash_daily nicht, der Lernstand bleibt unverändert.

create table if not exists public.flash_settings (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  plan       jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.flash_settings enable row level security;

revoke all on public.flash_settings from anon, authenticated;
grant select, insert, update, delete on public.flash_settings to authenticated;

drop policy if exists flash_settings_own on public.flash_settings;
create policy flash_settings_own on public.flash_settings
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
