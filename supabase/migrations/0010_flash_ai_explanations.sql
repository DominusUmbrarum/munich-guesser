-- E-Ship Lernkarten: serverseitiger Cache der KI-Erklärungen („Warum ist das richtig?“, Begriffe).
-- Rein additiv. Nur die API-Route /api/explain liest und schreibt (mit dem Service-Role-Key);
-- für anon/authenticated gibt es keinen Zugriff.

create table if not exists public.flash_ai_explanations (
  key        text primary key,              -- why:<frage-id>:<gewählte option> oder term:<woche>:<begriff>
  kind       text not null check (kind in ('why', 'term')),
  week       text not null,
  text       text not null,
  model      text not null,
  created_at timestamptz not null default now()
);

alter table public.flash_ai_explanations enable row level security;
revoke all on public.flash_ai_explanations from anon, authenticated;
