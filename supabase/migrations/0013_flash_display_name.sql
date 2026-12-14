-- Bestenliste: optionaler Anzeigename (flash_profile.display_name). Ohne Eintrag gilt weiter flash_accounts.username bzw. der bisherige Fallback. Baut auf 0012_flash_security_accounts auf.
-- Rein additiv: neue nullable Spalte, flash_leaderboard() liefert dieselben Spalten wie zuvor.

alter table public.flash_profile
  add column if not exists display_name text check (display_name is null or char_length(display_name) between 1 and 40);

drop function if exists public.flash_leaderboard();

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
      -- alle je beantworteten Prüfungsfragen (exakt aus den Fragen-Zählern)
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
    coalesce(nullif(btrim(p.display_name), ''),
             a.username,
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


-- Anzeigename für den ersten Nutzer
insert into public.flash_profile (user_id, display_name)
select id, 'Moritz' from auth.users where email = 'moritzbastianschneider@gmail.com'
on conflict (user_id) do update set display_name = excluded.display_name;
