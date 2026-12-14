-- E-Ship Lernkarten: Sicherheits-Update und neues Login (E-Mail + Nutzername).
-- Nur Objekte mit dem Präfix flash_. Bestehende Lerndaten und bestehende Accounts werden NICHT verändert.
--
-- 1) flash_accounts: eindeutiger Nutzername pro Account (Groß-/Kleinschreibung egal).
--    Wird ausschließlich vom Trigger beim Anlegen eines E-Ship-Accounts befüllt (app = 'eship' in den Metadaten).
-- 2) Hilfsfunktionen nur für den Server (service_role): Nutzername frei? / E-Mail zu einem Nutzernamen.
-- 3) Lerndaten nur für Accounts mit bestätigter E-Mail (zusätzliche Bedingung in den Policies).
-- 4) KI-Kosten: zusätzlich ein Tageslimit pro Nutzer, damit niemand das Gesamtlimit allein verbraucht.
-- 5) Bestenliste zeigt den Nutzernamen statt des Teils der E-Mail-Adresse vor dem @.

-- ---------------------------------------------------------------------------------------------
-- 1) Nutzernamen
create table if not exists public.flash_accounts (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  username   text not null check (username ~ '^[A-Za-z0-9_.]{3,20}$'),
  created_at timestamptz not null default now()
);
create unique index if not exists flash_accounts_username_lower on public.flash_accounts (lower(username));

alter table public.flash_accounts enable row level security;
revoke all on public.flash_accounts from anon, authenticated;
grant select on public.flash_accounts to authenticated;

drop policy if exists flash_accounts_own on public.flash_accounts;
create policy flash_accounts_own on public.flash_accounts
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Ist ein Nutzername schon vergeben? Prüft neue Accounts und die alten München-Guessr-Accounts
-- (deren Nutzername steckt in der Fake-Adresse name@users.muenchen-guessr.app bzw. in den Metadaten).
create or replace function public.flash_username_taken(p_username text, p_exclude uuid default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.flash_accounts a
                 where lower(a.username) = lower(p_username) and a.user_id is distinct from p_exclude)
      or exists (
        select 1 from auth.users u
        where u.id is distinct from p_exclude
          and (lower(u.email) = lower(p_username) || '@users.muenchen-guessr.app'
               or lower(u.raw_user_meta_data->>'username') = lower(p_username))
      );
$$;

-- E-Mail-Adresse zu einem Nutzernamen (für das Login mit Nutzername). Nur der Server darf das aufrufen,
-- damit niemand von außen E-Mail-Adressen abfragen kann.
create or replace function public.flash_login_email(p_username text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select u.email from public.flash_accounts a join auth.users u on u.id = a.user_id
      where lower(a.username) = lower(p_username) limit 1),
    (select u.email from auth.users u
      where lower(u.email) = lower(p_username) || '@users.muenchen-guessr.app' limit 1)
  );
$$;

revoke all on function public.flash_username_taken(text, uuid) from public, anon, authenticated;
revoke all on function public.flash_login_email(text)    from public, anon, authenticated;
grant execute on function public.flash_username_taken(text, uuid) to service_role;
grant execute on function public.flash_login_email(text)    to service_role;

-- Beim Anlegen eines E-Ship-Accounts den Nutzernamen eintragen. Ist er vergeben oder ungültig,
-- schlägt die ganze Registrierung fehl (kein halb angelegter Account). Andere Apps im selben
-- Supabase-Projekt (ohne app = 'eship') sind nicht betroffen.
create or replace function public.flash_on_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := new.raw_user_meta_data->>'username';
begin
  if coalesce(new.raw_user_meta_data->>'app', '') <> 'eship' then
    return new;
  end if;
  if v_name is null or v_name !~ '^[A-Za-z0-9_.]{3,20}$' then
    raise exception 'flash_invalid_username' using errcode = '22023';
  end if;
  if public.flash_username_taken(v_name, new.id) then
    raise exception 'flash_username_taken' using errcode = '23505';
  end if;
  insert into public.flash_accounts (user_id, username) values (new.id, v_name);
  return new;
end;
$$;
revoke all on function public.flash_on_new_user() from public, anon, authenticated;

drop trigger if exists flash_on_new_user on auth.users;
create trigger flash_on_new_user
  after insert on auth.users
  for each row execute function public.flash_on_new_user();

-- ---------------------------------------------------------------------------------------------
-- 3) Nur bestätigte E-Mail-Adressen dürfen Lerndaten lesen/schreiben (zusätzliche Absicherung zur
--    Supabase-Einstellung „Confirm email“). Alle bisherigen Accounts sind bestätigt.
create or replace function public.flash_email_confirmed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select u.email_confirmed_at is not null from auth.users u where u.id = (select auth.uid())), false);
$$;
revoke all on function public.flash_email_confirmed() from public, anon;
grant execute on function public.flash_email_confirmed() to authenticated;

drop policy if exists flash_card_states_own on public.flash_card_states;
create policy flash_card_states_own on public.flash_card_states
  for all to authenticated
  using (user_id = (select auth.uid()) and (select public.flash_email_confirmed()))
  with check (user_id = (select auth.uid()) and (select public.flash_email_confirmed()));

drop policy if exists flash_daily_own on public.flash_daily;
create policy flash_daily_own on public.flash_daily
  for all to authenticated
  using (user_id = (select auth.uid()) and (select public.flash_email_confirmed()))
  with check (user_id = (select auth.uid()) and (select public.flash_email_confirmed()));

drop policy if exists flash_settings_own on public.flash_settings;
create policy flash_settings_own on public.flash_settings
  for all to authenticated
  using (user_id = (select auth.uid()) and (select public.flash_email_confirmed()))
  with check (user_id = (select auth.uid()) and (select public.flash_email_confirmed()));

drop policy if exists flash_profile_own on public.flash_profile;
create policy flash_profile_own on public.flash_profile
  for all to authenticated
  using (user_id = (select auth.uid()) and (select public.flash_email_confirmed()))
  with check (user_id = (select auth.uid()) and (select public.flash_email_confirmed()));

-- ---------------------------------------------------------------------------------------------
-- 4) Tageslimit pro Nutzer (zusätzlich zum Gesamtlimit)
create table if not exists public.flash_ai_usage_user (
  day     date not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  calls   integer not null default 0,
  primary key (day, user_id)
);
alter table public.flash_ai_usage_user enable row level security;
revoke all on public.flash_ai_usage_user from anon, authenticated;

-- Zählt einen Aufruf, wenn weder das Nutzer- noch das Gesamtlimit erreicht ist. true = Aufruf erlaubt.
create or replace function public.flash_ai_take_call_user(p_user uuid, max_user integer, max_calls integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'Europe/Berlin')::date;
  ok boolean;
begin
  insert into public.flash_ai_usage_user as u (day, user_id, calls)
  values (v_day, p_user, 1)
  on conflict (day, user_id) do update set calls = u.calls + 1
  where u.calls < max_user
  returning true into ok;
  if not coalesce(ok, false) then
    return false;
  end if;
  ok := null;
  insert into public.flash_ai_usage as g (day, calls)
  values (v_day, 1)
  on conflict (day) do update set calls = g.calls + 1
  where g.calls < max_calls
  returning true into ok;
  if not coalesce(ok, false) then
    -- Gesamtlimit erreicht: den Nutzer-Zähler nicht verbrauchen
    update public.flash_ai_usage_user set calls = calls - 1 where day = v_day and user_id = p_user;
    return false;
  end if;
  return true;
end;
$$;
revoke all on function public.flash_ai_take_call_user(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.flash_ai_take_call_user(uuid, integer, integer) to service_role;

-- alte Funktion: festen search_path setzen (vorher "public")
alter function public.flash_ai_take_call(integer) set search_path = '';

-- ---------------------------------------------------------------------------------------------
-- 5) Bestenliste: Nutzername statt E-Mail-Teil (gleiche Spalten wie 0009)
create or replace function public.flash_leaderboard()
returns table (
  username       text,
  is_me          boolean,
  hidden         boolean,
  reviews_today  integer,
  reviews_total  integer,
  streak         integer,
  cards_started  integer,
  cards_seen_today integer,
  last_active    timestamptz,
  last_kind      text,
  quiz_today     integer,
  quiz_total     integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me    uuid := (select auth.uid());
  v_today date := (now() at time zone 'Europe/Berlin')::date;
begin
  if v_me is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  with runs as (
    select g.user_id, count(*) as n, max(g.day) as last_day
    from (
      select f.user_id, f.day,
             f.day - (row_number() over (partition by f.user_id order by f.day))::int as grp
      from public.flash_daily f
      where f.reviews > 0
    ) g
    group by g.user_id, g.grp
  ),
  streaks as (
    select r.user_id, max(r.n) as n
    from runs r
    where r.last_day >= v_today - 1
    group by r.user_id
  ),
  cards as (
    select
      s.user_id,
      count(*) filter (where s.card_id !~ '^q:'
                         and coalesce((s.state->>'deleted')::boolean, false) = false
                         and (s.state->>'phase') is distinct from 'new') as started,
      count(*) filter (where s.card_id !~ '^q:'
                         and coalesce((s.state->>'deleted')::boolean, false) = false
                         and (s.state->>'phase') is distinct from 'new'
                         and (s.updated_at at time zone 'Europe/Berlin')::date = v_today) as seen_today,
      coalesce(sum(case when s.card_id ~ '^q:'
                        then coalesce((s.state->>'ok')::int, 0) + coalesce((s.state->>'bad')::int, 0) end), 0) as quiz_all,
      max(s.updated_at)                                                  as last_update,
      (array_agg(s.card_id order by s.updated_at desc))[1]               as last_card
    from public.flash_card_states s
    group by s.user_id
  ),
  days as (
    select f.user_id,
           sum(f.reviews)                                                  as total,
           coalesce(sum(f.reviews) filter (where f.day = v_today), 0)      as today,
           coalesce(sum(f.quiz_reviews) filter (where f.day = v_today), 0) as quiz_today,
           max(f.day)                                                      as last_day
    from public.flash_daily f
    group by f.user_id
  )
  select
    -- Metadaten kann jeder Nutzer selbst ändern, daher nicht verwenden (sonst könnte man sich als jemand anderes ausgeben)
    coalesce(a.username,
             case when u.email like '%@users.muenchen-guessr.app' then split_part(u.email, '@', 1) end,
             'Nutzer ' || left(u.id::text, 4))::text,
    (u.id = v_me),
    coalesce(p.hidden, false),
    coalesce(d.today, 0)::int,
    coalesce(d.total, 0)::int,
    coalesce(st.n, 0)::int,
    coalesce(c.started, 0)::int,
    coalesce(c.seen_today, 0)::int,
    greatest(c.last_update, d.last_day::timestamptz),
    case when c.last_card ~ '^q:' then 'quiz' when c.last_card is not null then 'card' else null end,
    least(coalesce(d.quiz_today, 0), coalesce(d.today, 0))::int,
    least(coalesce(c.quiz_all, 0), coalesce(d.total, 0))::int
  from auth.users u
  left join public.flash_accounts a on a.user_id = u.id
  left join cards c on c.user_id = u.id
  left join days d on d.user_id = u.id
  left join streaks st on st.user_id = u.id
  left join public.flash_profile p on p.user_id = u.id
  where u.id = v_me
     or (not coalesce(p.hidden, false) and (coalesce(c.started, 0) > 0 or coalesce(d.total, 0) > 0))
  order by coalesce(d.today, 0) desc, coalesce(d.total, 0) desc, 1
  limit 200;
end;
$$;

revoke all on function public.flash_leaderboard() from public, anon;
grant execute on function public.flash_leaderboard() to authenticated;
