-- Rode no Supabase: SQL Editor → cole e execute (ou `supabase db push`)
-- Organização semanal: um board (estilo scrum) por semana, com tarefas em 3 colunas.

-- ============ BOARDS ============
create table if not exists public.weekly_boards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  week_start date not null,
  title text,
  created_at timestamptz not null default now(),
  unique (user_id, week_start)
);

create index if not exists weekly_boards_user_week_idx on public.weekly_boards (user_id, week_start desc);

-- ============ TAREFAS ============
create table if not exists public.weekly_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  board_id uuid not null references public.weekly_boards on delete cascade,
  title text not null default '',
  status text not null default 'todo' check (status in ('todo', 'doing', 'completed')),
  position int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists weekly_tasks_board_idx on public.weekly_tasks (board_id, status, position);

-- ============ RLS ============
alter table public.weekly_boards enable row level security;
alter table public.weekly_tasks enable row level security;

drop policy if exists "own weekly boards" on public.weekly_boards;
create policy "own weekly boards" on public.weekly_boards
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own weekly tasks" on public.weekly_tasks;
create policy "own weekly tasks" on public.weekly_tasks
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
