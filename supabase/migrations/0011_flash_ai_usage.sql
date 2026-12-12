-- E-Ship Lernkarten: KI-Kosten im Griff.
-- 1) Antwort-Cache erlaubt alle Aufrufarten (bisher fehlten card, detail, grade → diese wurden nicht gespeichert).
-- 2) Tageszähler für OpenAI-Aufrufe (Tageslimit, Tag nach deutscher Zeit), gilt über alle Server-Instanzen.
-- Nur die API-Routen nutzen beides (Service-Role-Key); anon/authenticated haben keinen Zugriff.

alter table public.flash_ai_explanations drop constraint if exists flash_ai_explanations_kind_check;
alter table public.flash_ai_explanations
  add constraint flash_ai_explanations_kind_check check (kind in ('why', 'term', 'card', 'detail', 'grade'));

create table if not exists public.flash_ai_usage (
  day   date primary key,
  calls integer not null default 0
);
alter table public.flash_ai_usage enable row level security;
revoke all on public.flash_ai_usage from anon, authenticated;

-- Zählt einen Aufruf, wenn das Limit noch nicht erreicht ist. true = Aufruf erlaubt.
create or replace function public.flash_ai_take_call(max_calls integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare ok boolean;
begin
  insert into public.flash_ai_usage as u (day, calls)
  values ((now() at time zone 'Europe/Berlin')::date, 1)
  on conflict (day) do update set calls = u.calls + 1
  where u.calls < max_calls
  returning true into ok;
  return coalesce(ok, false);
end;
$$;

revoke all on function public.flash_ai_take_call(integer) from public, anon, authenticated;
grant execute on function public.flash_ai_take_call(integer) to service_role;
