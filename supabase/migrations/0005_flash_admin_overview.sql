-- E-Ship Lernkarten: Fortschrittsübersicht aller Nutzer, nur für den Admin-Account.
-- Die Prüfung passiert in der Datenbank (nicht nur in der Webseite): Alle anderen bekommen einen Fehler.
-- Nur Objekte mit dem Präfix flash_. Die Tabellen-Policies (jeder sieht nur seine eigenen Zeilen) bleiben unverändert.

create or replace function public.flash_is_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce((select auth.uid()) = '67c77667-587f-41a9-b191-53092b5692a2'::uuid, false);
$$;

create or replace function public.flash_admin_overview()
returns table (
  username       text,
  cards_started  integer,
  cards_learning integer,
  cards_review   integer,
  cards_mature   integer,
  lapses         integer,
  quiz_ok        integer,
  quiz_bad       integer,
  reviews_total  integer,
  reviews_today  integer,
  last_active    timestamptz,
  joined         timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.flash_is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select
    split_part(u.email, '@', 1)::text,
    coalesce(c.started, 0)::int,
    coalesce(c.learning, 0)::int,
    coalesce(c.review, 0)::int,
    coalesce(c.mature, 0)::int,
    coalesce(c.lapses, 0)::int,
    coalesce(c.quiz_ok, 0)::int,
    coalesce(c.quiz_bad, 0)::int,
    coalesce(d.total, 0)::int,
    coalesce(d.today, 0)::int,
    greatest(c.last_update, d.last_day::timestamptz),
    u.created_at
  from auth.users u
  left join (
    select
      s.user_id,
      count(*) filter (where s.card_id !~ '^q:' and coalesce((s.state->>'deleted')::boolean, false) = false
                         and (s.state->>'phase') is distinct from 'new')                         as started,
      count(*) filter (where s.card_id !~ '^q:' and coalesce((s.state->>'deleted')::boolean, false) = false
                         and (s.state->>'phase') in ('learn', 'relearn'))                        as learning,
      count(*) filter (where s.card_id !~ '^q:' and coalesce((s.state->>'deleted')::boolean, false) = false
                         and (s.state->>'phase') = 'review')                                     as review,
      count(*) filter (where s.card_id !~ '^q:' and coalesce((s.state->>'deleted')::boolean, false) = false
                         and (s.state->>'phase') = 'review'
                         and coalesce((s.state->>'ivl')::numeric, 0) >= 21)                      as mature,
      coalesce(sum((s.state->>'lapses')::numeric) filter (where s.card_id !~ '^q:'), 0)          as lapses,
      coalesce(sum((s.state->>'ok')::numeric)  filter (where s.card_id ~ '^q:'), 0)              as quiz_ok,
      coalesce(sum((s.state->>'bad')::numeric) filter (where s.card_id ~ '^q:'), 0)              as quiz_bad,
      max(s.updated_at)                                                                          as last_update
    from public.flash_card_states s
    group by s.user_id
  ) c on c.user_id = u.id
  left join (
    select
      f.user_id,
      sum(f.reviews)                                                                             as total,
      coalesce(sum(f.reviews) filter (where f.day = (now() at time zone 'Europe/Berlin')::date), 0) as today,
      max(f.day)                                                                                 as last_day
    from public.flash_daily f
    group by f.user_id
  ) d on d.user_id = u.id
  where c.user_id is not null or d.user_id is not null or u.email like '%@users.muenchen-guessr.app'
  order by coalesce(c.started, 0) desc, u.created_at;
end;
$$;

revoke all on function public.flash_is_admin()       from public, anon;
revoke all on function public.flash_admin_overview() from public, anon;
grant execute on function public.flash_is_admin()       to authenticated;
grant execute on function public.flash_admin_overview() to authenticated;
