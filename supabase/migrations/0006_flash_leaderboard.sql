-- E-Ship Lernkarten: Bestenliste und Live-Aktivität für alle eingeloggten Nutzer.
-- Jeder sieht nur eine schmale Auswahl (Name, Zähler, Zeitstempel), nie Antworten oder Karteninhalte.
-- Wer nicht auftauchen will, setzt flash_profile.hidden. Nur Objekte mit dem Präfix flash_.
-- Die Tabellen-Policies der Lerndaten (jeder sieht nur seine eigenen Zeilen) bleiben unverändert.

create table if not exists public.flash_profile (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  hidden     boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.flash_profile enable row level security;
revoke all on public.flash_profile from anon, authenticated;
grant select, insert, update, delete on public.flash_profile to authenticated;

drop policy if exists flash_profile_own on public.flash_profile;
create policy flash_profile_own on public.flash_profile
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create or replace function public.flash_leaderboard()
returns table (
  username       text,
  is_me          boolean,
  hidden         boolean,
  reviews_today  integer,
  reviews_total  integer,
  streak         integer,
  cards_started  integer,
  last_active    timestamptz,
  last_kind      text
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
    -- aufeinanderfolgende Lerntage zu einer Serie zusammenfassen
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
    -- Serie zählt, solange heute oder gestern gelernt wurde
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
      max(s.updated_at)                                                  as last_update,
      (array_agg(s.card_id order by s.updated_at desc))[1]               as last_card
    from public.flash_card_states s
    group by s.user_id
  ),
  days as (
    select f.user_id,
           sum(f.reviews)                                                  as total,
           coalesce(sum(f.reviews) filter (where f.day = v_today), 0)      as today,
           max(f.day)                                                      as last_day
    from public.flash_daily f
    group by f.user_id
  )
  select
    split_part(u.email, '@', 1)::text,
    (u.id = v_me),
    coalesce(p.hidden, false),
    coalesce(d.today, 0)::int,
    coalesce(d.total, 0)::int,
    coalesce(st.n, 0)::int,
    coalesce(c.started, 0)::int,
    greatest(c.last_update, d.last_day::timestamptz),
    case when c.last_card ~ '^q:' then 'quiz' when c.last_card is not null then 'card' else null end
  from auth.users u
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
