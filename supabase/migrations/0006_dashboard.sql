-- Rode no Supabase: SQL Editor → cole e execute (ou `supabase db push`)
-- Dashboard: links rápidos (infos de interesse) e conexão Google (Gmail + Calendar).

-- ============ LINKS RÁPIDOS ============
create table if not exists public.dashboard_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  label text not null,
  url text not null,
  position int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists dashboard_links_user_idx on public.dashboard_links (user_id, position);

alter table public.dashboard_links enable row level security;

drop policy if exists "own dashboard_links" on public.dashboard_links;
create policy "own dashboard_links" on public.dashboard_links
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ============ CONEXÃO GOOGLE (Gmail + Calendar) ============
create table if not exists public.google_connections (
  user_id uuid primary key references auth.users on delete cascade,
  access_token text not null,
  refresh_token text not null,
  scope text not null,
  expires_at timestamptz not null,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.google_connections enable row level security;

drop policy if exists "own google_connections" on public.google_connections;
create policy "own google_connections" on public.google_connections
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
