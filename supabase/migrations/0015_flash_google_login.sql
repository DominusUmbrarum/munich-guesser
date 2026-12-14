-- E-Ship Lernkarten: Anmelden mit Google.
-- Google-Accounts haben keinen Nutzernamen; die Seite fragt nach dem ersten Login danach
-- (Server-Route /api/account/username → flash_set_username aus 0014).
-- Hat jemand aus Versehen mit Google einen zweiten, leeren Account angelegt (obwohl er schon einen
-- alten Account mit Nutzername hat), darf er diesen neuen Account wieder verwerfen. Diese Funktion
-- prüft, ob das gefahrlos geht: nur Google-Anmeldung, jünger als 1 Stunde, kein Nutzername und
-- keinerlei Daten in irgendeiner Tabelle (auch nicht von den anderen Apps im selben Projekt).
create or replace function public.flash_can_discard(p_user uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  t text;
  found boolean;
begin
  if not exists (select 1 from auth.users where id = p_user and created_at > now() - interval '1 hour') then
    return false;
  end if;
  if not exists (select 1 from auth.identities where user_id = p_user)
     or exists (select 1 from auth.identities where user_id = p_user and provider <> 'google') then
    return false;
  end if;
  for t in
    select c.table_name from information_schema.columns c
    join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name and tb.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.column_name = 'user_id'
  loop
    execute format('select exists (select 1 from public.%I where user_id::text = $1)', t) into found using p_user::text;
    if found then
      return false;
    end if;
  end loop;
  return true;
end;
$$;
revoke all on function public.flash_can_discard(uuid) from public, anon, authenticated;
grant execute on function public.flash_can_discard(uuid) to service_role;
