-- Rode no Supabase: SQL Editor → cole e execute (ou `supabase db push`)
-- Organização semanal por dia e período: cada tarefa passa a ter um dia (segunda a sexta) e um período do dia.
-- "feito / falta fazer" continua usando a coluna status (completed = feito).

alter table public.weekly_tasks
  add column if not exists day date,
  add column if not exists period text not null default 'manha'
    check (period in ('manha', 'tarde', 'noite'));

-- tarefas antigas ficam na segunda-feira da semana do board, de manhã
update public.weekly_tasks t
set day = b.week_start
from public.weekly_boards b
where t.board_id = b.id and t.day is null;

create index if not exists weekly_tasks_day_idx on public.weekly_tasks (board_id, day, period, position);
