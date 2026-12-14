-- E-Ship Lernkarten: alte Accounts (name@users.muenchen-guessr.app) bekommen eine echte E-Mail-Adresse.
-- Ablauf (Variante A): Nach dem Login fragt die Seite nach einer echten Adresse. Vorher wird der bisherige
-- Nutzername fest in flash_accounts eingetragen, damit Login mit Nutzername und Eindeutigkeit auch nach dem
-- Wechsel der Adresse funktionieren. Lernstand und Konto bleiben unverändert (gleiche Nutzer-ID).
-- Außerdem: Anzeigename (flash_profile.display_name, Migration 0013) darf nur der Server setzen, sonst
-- könnte sich jeder in der Bestenliste z. B. „Moritz“ nennen.

-- Nutzernamen für einen Account festlegen, falls er noch keinen hat. Nur für den Server (service_role).
-- Ergebnis: 'ok' (eingetragen), 'exists' (hat schon einen), 'taken' (vergeben), 'invalid' (ungültig), 'no_user'.
create or replace function public.flash_set_username(p_user uuid, p_username text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from auth.users where id = p_user) then
    return 'no_user';
  end if;
  if exists (select 1 from public.flash_accounts where user_id = p_user) then
    return 'exists';
  end if;
  if p_username is null or p_username !~ '^[A-Za-z0-9_.]{3,20}$' then
    return 'invalid';
  end if;
  if public.flash_username_taken(p_username, p_user) then
    return 'taken';
  end if;
  insert into public.flash_accounts (user_id, username) values (p_user, p_username);
  return 'ok';
exception when unique_violation then
  return 'taken';
end;
$$;
revoke all on function public.flash_set_username(uuid, text) from public, anon, authenticated;
grant execute on function public.flash_set_username(uuid, text) to service_role;

-- Anzeigename nicht vom Browser aus setzbar: nur hidden/updated_at bleiben für Nutzer schreibbar.
revoke insert, update on public.flash_profile from authenticated;
grant insert (user_id, hidden, updated_at) on public.flash_profile to authenticated;
-- user_id muss dabei sein, weil upsert alle mitgeschickten Spalten setzt (RLS erlaubt nur die eigene ID)
grant update (user_id, hidden, updated_at) on public.flash_profile to authenticated;
