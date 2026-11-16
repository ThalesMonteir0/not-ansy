-- Rode no Supabase: SQL Editor → cole e execute (ou `supabase db push`)
-- Listas/tags no acervo (ex.: "Conforto", "Comédia romântica"). Um item pode estar em várias.

alter table public.library_items
  add column if not exists tags text[] not null default '{}';

create index if not exists library_tags_idx on public.library_items using gin (tags);
