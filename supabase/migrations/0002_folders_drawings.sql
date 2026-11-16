-- Rode no Supabase: SQL Editor → cole e execute (ou `supabase db push`)
-- Pastas aninhadas + desenhos (Excalidraw) no diário.

-- ============ PASTAS ============
create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null default '',
  parent_id uuid references public.folders on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists folders_user_parent_idx on public.folders (user_id, parent_id);

alter table public.folders enable row level security;

drop policy if exists "own folders" on public.folders;
create policy "own folders" on public.folders
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ============ ENTRADAS: pasta, tipo e desenho ============
alter table public.entries
  add column if not exists folder_id uuid references public.folders on delete cascade,
  add column if not exists kind text not null default 'note',
  add column if not exists drawing jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'entries_kind_check') then
    alter table public.entries
      add constraint entries_kind_check check (kind in ('note', 'drawing'));
  end if;
end $$;

create index if not exists entries_user_folder_idx on public.entries (user_id, folder_id);
