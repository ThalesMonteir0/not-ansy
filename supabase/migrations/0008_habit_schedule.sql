-- Rode no Supabase: SQL Editor → cole e execute (ou `supabase db push`)
-- Frequência do hábito: todos os dias ou só dias úteis (segunda a sexta).
-- Em hábitos de dias úteis, o fim de semana não conta nas métricas nem quebra a ofensiva.

alter table public.habit_tracker_habits
  add column if not exists schedule text not null default 'daily'
    check (schedule in ('daily', 'weekdays'));
