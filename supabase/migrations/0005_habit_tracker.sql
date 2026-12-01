-- Rode no Supabase: SQL Editor → cole e execute (ou `supabase db push`)
-- Habit tracker: lista única de hábitos (reaproveitada em todos os meses),
-- check diário por hábito, e dados por dia (nota memorável + horas de sono).

-- ============ HÁBITOS ============
-- kind = 'build' (hábito a construir) ou 'avoid' (vício/hábito destrutivo a evitar)
create table if not exists public.habit_tracker_habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  kind text not null default 'build' check (kind in ('build', 'avoid')),
  position int not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists habit_tracker_habits_user_idx
  on public.habit_tracker_habits (user_id, kind, position);

-- ============ CHECKS DIÁRIOS ============
create table if not exists public.habit_tracker_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  habit_id uuid not null references public.habit_tracker_habits on delete cascade,
  date date not null,
  checked boolean not null default false,
  unique (habit_id, date)
);

create index if not exists habit_tracker_checks_user_date_idx
  on public.habit_tracker_checks (user_id, date);

-- ============ DADOS POR DIA (nota + sono) ============
create table if not exists public.habit_tracker_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  note text,
  sleep_hours numeric(3, 1) check (sleep_hours is null or (sleep_hours between 2 and 7)),
  unique (user_id, date)
);

create index if not exists habit_tracker_days_user_date_idx
  on public.habit_tracker_days (user_id, date);

-- ============ RLS ============
alter table public.habit_tracker_habits enable row level security;
alter table public.habit_tracker_checks enable row level security;
alter table public.habit_tracker_days enable row level security;

drop policy if exists "own habit_tracker_habits" on public.habit_tracker_habits;
create policy "own habit_tracker_habits" on public.habit_tracker_habits
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own habit_tracker_checks" on public.habit_tracker_checks;
create policy "own habit_tracker_checks" on public.habit_tracker_checks
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own habit_tracker_days" on public.habit_tracker_days;
create policy "own habit_tracker_days" on public.habit_tracker_days
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
