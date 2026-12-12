"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Icon, { type IconName } from "@/components/Icon";
import { createClient } from "@/lib/supabase/client";

type Period = "manha" | "tarde" | "noite";

type BoardRow = { id: string; week_start: string };

type TaskRow = {
  id: string;
  board_id: string;
  title: string;
  status: "todo" | "doing" | "completed";
  position: number;
  day: string | null; // YYYY-MM-DD
  period: Period | null;
};

const PERIODS: { id: Period; label: string; icon: IconName }[] = [
  { id: "manha", label: "Manhã", icon: "sun" },
  { id: "tarde", label: "Tarde", icon: "cloudSun" },
  { id: "noite", label: "Noite", icon: "moon" },
];

const WEEKDAYS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta"];

function pad2(n: number) {
  return String(n).padStart(2, "0");
}
function toISODate(d: Date) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function parseISO(iso: string) {
  return new Date(`${iso}T00:00:00`);
}
function mondayOf(date: Date) {
  const d = new Date(date);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  d.setHours(0, 0, 0, 0);
  return d;
}
function addDays(d: Date, n: number) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}
function rangeLabel(monday: Date) {
  const end = addDays(monday, 6);
  const month = (d: Date) => d.toLocaleDateString("pt-BR", { month: "long" });
  if (monday.getMonth() === end.getMonth()) return `${monday.getDate()} a ${end.getDate()} de ${month(end)}`;
  const short = (d: Date) => d.toLocaleDateString("pt-BR", { day: "numeric", month: "short" }).replace(".", "");
  return `${short(monday)} a ${short(end)}`;
}

// tarefas antigas (sem dia/período) caem na segunda, de manhã
const dayOf = (t: TaskRow, board: BoardRow | null) => t.day ?? board?.week_start ?? "";
const periodOf = (t: TaskRow): Period => t.period ?? "manha";

export default function WeeklyBoard() {
  const supabase = useMemo(() => createClient(), []);
  const [monday, setMonday] = useState(() => mondayOf(new Date()));
  const [board, setBoard] = useState<BoardRow | null>(null);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [dragOver, setDragOver] = useState<string | null>(null);

  const weekISO = toISODate(monday);
  const todayISO = toISODate(new Date());
  const days = useMemo(
    () => WEEKDAYS.map((label, i) => ({ label, iso: toISODate(addDays(monday, i)) })),
    [monday],
  );

  // modal de nova tarefa
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formDay, setFormDay] = useState(days[0].iso);
  const [formPeriod, setFormPeriod] = useState<Period>("manha");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      const { data: b } = await supabase.from("weekly_boards").select("id, week_start").eq("week_start", weekISO).maybeSingle();
      let list: TaskRow[] = [];
      if (b) {
        const { data } = await supabase
          .from("weekly_tasks")
          .select("*")
          .eq("board_id", b.id)
          .order("position", { ascending: true });
        list = (data ?? []) as TaskRow[];
      }
      if (cancelled) return;
      setBoard(b ?? null);
      setTasks(list);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, weekISO]);

  // o board da semana só é criado quando a primeira tarefa é adicionada
  const ensureBoard = useCallback(async (): Promise<BoardRow | null> => {
    if (board) return board;
    const { data, error } = await supabase.from("weekly_boards").insert({ week_start: weekISO }).select("id, week_start").single();
    if (error) {
      alert(error.message);
      return null;
    }
    setBoard(data);
    return data;
  }, [board, supabase, weekISO]);

  function openNew(day?: string, period: Period = "manha") {
    setFormTitle("");
    setFormDay(day && days.some((d) => d.iso === day) ? day : days.find((d) => d.iso === todayISO)?.iso ?? days[0].iso);
    setFormPeriod(period);
    dialogRef.current?.showModal();
  }

  async function submitNew(e: React.FormEvent) {
    e.preventDefault();
    const title = formTitle.trim();
    if (!title) return;
    const b = await ensureBoard();
    if (!b) return;
    const position = tasks.filter((t) => dayOf(t, b) === formDay && periodOf(t) === formPeriod).length;
    const { data, error } = await supabase
      .from("weekly_tasks")
      .insert({ board_id: b.id, title, status: "todo", position, day: formDay, period: formPeriod })
      .select()
      .single();
    if (error) return alert(error.message);
    setTasks((list) => [...list, data as TaskRow]);
    dialogRef.current?.close();
  }

  async function toggleDone(task: TaskRow) {
    const status = task.status === "completed" ? "todo" : "completed";
    setTasks((list) => list.map((t) => (t.id === task.id ? { ...t, status } : t)));
    await supabase.from("weekly_tasks").update({ status }).eq("id", task.id);
  }

  async function renameTask(id: string, title: string) {
    setTasks((list) => list.map((t) => (t.id === id ? { ...t, title } : t)));
    await supabase.from("weekly_tasks").update({ title }).eq("id", id);
  }

  async function deleteTask(id: string) {
    setTasks((list) => list.filter((t) => t.id !== id));
    await supabase.from("weekly_tasks").delete().eq("id", id);
  }

  async function moveTask(taskId: string, day: string, period: Period, beforeId: string | null) {
    const moving = tasks.find((t) => t.id === taskId);
    if (!moving) return;
    if (beforeId === taskId) return;

    const target = tasks
      .filter((t) => t.id !== taskId && dayOf(t, board) === day && periodOf(t) === period)
      .sort((a, b) => a.position - b.position);
    const at = beforeId ? target.findIndex((t) => t.id === beforeId) : -1;
    const moved: TaskRow = { ...moving, day, period };
    if (at === -1) target.push(moved);
    else target.splice(at, 0, moved);
    const renumbered = target.map((t, i) => ({ ...t, position: i }));

    const byId = new Map(renumbered.map((t) => [t.id, t]));
    setTasks((list) => list.map((t) => byId.get(t.id) ?? t));

    await Promise.all(
      renumbered
        .filter((t) => {
          const before = tasks.find((x) => x.id === t.id);
          return !before || before.day !== t.day || before.period !== t.period || before.position !== t.position;
        })
        .map((t) =>
          supabase.from("weekly_tasks").update({ day: t.day, period: t.period, position: t.position }).eq("id", t.id),
        ),
    );
  }

  function handleDrop(e: React.DragEvent, day: string, period: Period, beforeId: string | null) {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(null);
    const id = e.dataTransfer.getData("text/plain");
    if (id) moveTask(id, day, period, beforeId);
  }

  const done = tasks.filter((t) => t.status === "completed").length;
  const isThisWeek = weekISO === toISODate(mondayOf(new Date()));

  return (
    <main className="px-4 py-6 md:px-6">
      <header className="mb-5">
        <h1 className="text-2xl font-medium tracking-[-0.01em]">Organização Semanal</h1>
        <p className="mt-1 text-sm text-muted">A semana por dia e período</p>
      </header>

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <button onClick={() => setMonday((m) => addDays(m, -7))} className="btn-ghost" aria-label="Semana anterior">
            <Icon name="chevronLeft" size={18} />
          </button>
          <span className="min-w-44 text-center text-sm font-medium">{rangeLabel(monday)}</span>
          <button onClick={() => setMonday((m) => addDays(m, 7))} className="btn-ghost" aria-label="Próxima semana">
            <Icon name="chevron" size={18} />
          </button>
        </div>
        {!isThisWeek && (
          <button onClick={() => setMonday(mondayOf(new Date()))} className="chip">
            Hoje
          </button>
        )}
        {tasks.length > 0 && (
          <span className="num text-xs text-muted">
            {done}/{tasks.length} feitas
          </span>
        )}
        <button onClick={() => openNew()} className="btn-primary ml-auto gap-1.5">
          <Icon name="plus" size={16} />
          Nova tarefa
        </button>
      </div>

      <div
        className={`grid auto-cols-[17rem] grid-flow-col gap-3 overflow-x-auto pb-2 lg:auto-cols-auto lg:grid-flow-row lg:grid-cols-5 lg:overflow-visible ${
          loading ? "opacity-60" : ""
        }`}
      >
        {days.map((day, i) => {
          const dayTasks = tasks.filter((t) => dayOf(t, board) === day.iso);
          const isToday = day.iso === todayISO;
          const [, m, d] = day.iso.split("-");
          return (
            <section
              key={day.iso}
              className={`flex min-w-0 flex-col gap-2 rounded-xl border p-3 ${
                isToday ? "border-accent bg-accent-soft/40" : "border-line bg-surface"
              }`}
            >
              <div className="flex items-center justify-between">
                <h2 className="flex items-baseline gap-2 text-sm font-medium">
                  {WEEKDAYS[i]}
                  <span className="num text-xs font-normal text-muted">
                    {d}/{m}
                  </span>
                  {dayTasks.length > 0 && <span className="num text-xs font-normal text-muted">{dayTasks.length}</span>}
                </h2>
                <button onClick={() => openNew(day.iso)} className="btn-ghost" aria-label={`Nova tarefa na ${WEEKDAYS[i]}`}>
                  <Icon name="plus" size={16} />
                </button>
              </div>

              {PERIODS.map((p) => {
                const key = `${day.iso}:${p.id}`;
                const list = dayTasks.filter((t) => periodOf(t) === p.id).sort((a, b) => a.position - b.position);
                return (
                  <div
                    key={p.id}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOver(key);
                    }}
                    onDragLeave={() => dragOver === key && setDragOver(null)}
                    onDrop={(e) => handleDrop(e, day.iso, p.id, null)}
                    className={`flex min-h-24 flex-col gap-1.5 rounded-lg border p-2 transition-colors ${
                      dragOver === key ? "border-accent bg-accent-soft/60" : "border-line bg-bg"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
                      <Icon name={p.icon} size={14} />
                      {p.label}
                    </div>
                    {list.length === 0 && (
                      <p className="mt-2 text-center text-xs text-muted/70">Arraste para cá</p>
                    )}
                    {list.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        onToggle={() => toggleDone(task)}
                        onRename={(title) => renameTask(task.id, title)}
                        onDelete={() => deleteTask(task.id)}
                        onDrop={(e) => handleDrop(e, day.iso, p.id, task.id)}
                      />
                    ))}
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>

      <dialog
        ref={dialogRef}
        onClick={(e) => e.target === e.currentTarget && dialogRef.current?.close()}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-line bg-surface p-5 text-fg backdrop:bg-black/50"
      >
        <form onSubmit={submitNew} className="flex flex-col gap-3">
          <h3 className="text-sm font-medium">Nova tarefa</h3>
          <input
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            placeholder="O que precisa ser feito?"
            className="input text-sm"
            autoFocus
          />
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs text-muted">
              Dia
              <select value={formDay} onChange={(e) => setFormDay(e.target.value)} className="input text-sm text-fg">
                {days.map((d, i) => (
                  <option key={d.iso} value={d.iso}>
                    {WEEKDAYS[i]} {parseISO(d.iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted">
              Período
              <select
                value={formPeriod}
                onChange={(e) => setFormPeriod(e.target.value as Period)}
                className="input text-sm text-fg"
              >
                {PERIODS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => dialogRef.current?.close()} className="btn-ghost text-sm">
              Cancelar
            </button>
            <button type="submit" className="btn-primary text-sm">
              Adicionar
            </button>
          </div>
        </form>
      </dialog>
    </main>
  );
}

function TaskCard({
  task,
  onToggle,
  onRename,
  onDelete,
  onDrop,
}: {
  task: TaskRow;
  onToggle: () => void;
  onRename: (title: string) => void;
  onDelete: () => void;
  onDrop: (e: React.DragEvent) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(task.title);
  const isDone = task.status === "completed";

  return (
    <div
      draggable={!editing}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", task.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      className={`group flex cursor-grab items-start gap-2 rounded-lg border border-line bg-surface px-2 py-2 text-sm active:cursor-grabbing ${
        isDone ? "opacity-70" : ""
      }`}
    >
      <button
        onClick={onToggle}
        role="checkbox"
        aria-checked={isDone}
        aria-label={isDone ? "Marcar como falta fazer" : "Marcar como feita"}
        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
          isDone ? "border-accent bg-accent text-on-accent" : "border-muted hover:border-accent"
        }`}
      >
        {isDone && <Icon name="check" size={11} />}
      </button>

      <div className="min-w-0 flex-1">
        {editing ? (
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              setEditing(false);
              if (draft.trim()) onRename(draft.trim());
              else setDraft(task.title);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                setDraft(task.title);
                setEditing(false);
              }
            }}
            className="input h-7 w-full py-0.5 text-sm"
          />
        ) : (
          <button
            onDoubleClick={() => {
              setDraft(task.title);
              setEditing(true);
            }}
            title="Duplo clique para editar"
            className={`block w-full text-left break-words ${isDone ? "text-muted line-through" : ""}`}
          >
            {task.title}
          </button>
        )}
        <span className={`mt-1 inline-block text-[11px] ${isDone ? "text-accent" : "text-muted"}`}>
          {isDone ? "Feito" : "Falta fazer"}
        </span>
      </div>

      <button
        onClick={onDelete}
        className="text-xs text-muted opacity-0 transition-[opacity,color] group-hover:opacity-100 hover:text-danger focus-visible:opacity-100"
        aria-label="Remover tarefa"
      >
        ×
      </button>
    </div>
  );
}
