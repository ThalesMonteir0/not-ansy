"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Status = "todo" | "doing" | "completed";

type BoardRow = {
  id: string;
  week_start: string; // YYYY-MM-DD
  title: string | null;
};

type TaskRow = {
  id: string;
  board_id: string;
  title: string;
  status: Status;
  position: number;
};

const STATUSES: Status[] = ["todo", "doing", "completed"];
const STATUS_LABEL: Record<Status, string> = {
  todo: "A Fazer",
  doing: "Fazendo",
  completed: "Concluído",
};

function mondayOf(date: Date) {
  const d = new Date(date);
  const diff = (d.getDay() + 6) % 7; // 0 = segunda-feira
  d.setDate(d.getDate() - diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function toISODate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function weekLabel(weekStartISO: string) {
  const start = new Date(weekStartISO + "T00:00:00");
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const fmt = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  return `Semana de ${fmt(start)} a ${fmt(end)}`;
}

export default function WeeklyBoard() {
  const supabase = useMemo(() => createClient(), []);
  const [boards, setBoards] = useState<BoardRow[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [newWeekDate, setNewWeekDate] = useState("");
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [{ data: boardData }, { data: taskData }] = await Promise.all([
        supabase.from("weekly_boards").select("*").order("week_start", { ascending: false }),
        supabase.from("weekly_tasks").select("*").order("position", { ascending: true }),
      ]);
      const bs = boardData ?? [];
      setBoards(bs);
      setTasks(taskData ?? []);
      if (bs[0]) setOpen(new Set([bs[0].id]));
      setLoading(false);
    })();
  }, [supabase]);

  function toggleOpen(id: string) {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function createBoard(weekStart: Date) {
    const iso = toISODate(mondayOf(weekStart));
    const existing = boards.find((b) => b.week_start === iso);
    if (existing) {
      setOpen((prev) => new Set(prev).add(existing.id));
      return;
    }
    const { data, error } = await supabase
      .from("weekly_boards")
      .insert({ week_start: iso })
      .select()
      .single();
    if (error) return alert(error.message);
    setBoards((list) => [...list, data].sort((a, b) => (a.week_start < b.week_start ? 1 : -1)));
    setOpen((prev) => new Set(prev).add(data.id));
  }

  async function renameBoard(id: string, title: string) {
    setBoards((list) => list.map((b) => (b.id === id ? { ...b, title } : b)));
    await supabase.from("weekly_boards").update({ title: title || null }).eq("id", id);
  }

  async function deleteBoard(board: BoardRow) {
    if (!confirm(`Apagar o board "${weekLabel(board.week_start)}" e todas as tarefas?`)) return;
    await supabase.from("weekly_boards").delete().eq("id", board.id);
    setBoards((list) => list.filter((b) => b.id !== board.id));
    setTasks((list) => list.filter((t) => t.board_id !== board.id));
  }

  async function addTask(boardId: string, title: string) {
    const t = title.trim();
    if (!t) return;
    const count = tasks.filter((x) => x.board_id === boardId && x.status === "todo").length;
    const { data, error } = await supabase
      .from("weekly_tasks")
      .insert({ board_id: boardId, title: t, status: "todo", position: count })
      .select()
      .single();
    if (error) return alert(error.message);
    setTasks((list) => [...list, data]);
  }

  async function renameTask(id: string, title: string) {
    setTasks((list) => list.map((t) => (t.id === id ? { ...t, title } : t)));
    await supabase.from("weekly_tasks").update({ title }).eq("id", id);
  }

  async function deleteTask(id: string) {
    setTasks((list) => list.filter((t) => t.id !== id));
    await supabase.from("weekly_tasks").delete().eq("id", id);
  }

  async function moveTask(taskId: string, boardId: string, newStatus: Status, beforeTaskId: string | null) {
    const boardTasks = tasks.filter((t) => t.board_id === boardId);
    const moving = boardTasks.find((t) => t.id === taskId);
    if (!moving) return;
    if (moving.status === newStatus && beforeTaskId === taskId) return;

    const columns: Record<Status, TaskRow[]> = { todo: [], doing: [], completed: [] };
    for (const t of boardTasks) {
      if (t.id === taskId) continue;
      columns[t.status].push(t);
    }
    const target = columns[newStatus];
    const insertAt = beforeTaskId ? target.findIndex((t) => t.id === beforeTaskId) : -1;
    const movedTask: TaskRow = { ...moving, status: newStatus };
    if (insertAt === -1) target.push(movedTask);
    else target.splice(insertAt, 0, movedTask);

    const updated: TaskRow[] = [];
    for (const status of STATUSES) {
      columns[status].forEach((t, i) => updated.push({ ...t, position: i }));
    }

    setTasks((list) => {
      const others = list.filter((t) => t.board_id !== boardId);
      return [...others, ...updated];
    });

    const changed = updated.filter((u) => {
      const before = boardTasks.find((t) => t.id === u.id) ?? moving;
      return before.status !== u.status || before.position !== u.position;
    });
    await Promise.all(
      changed.map((t) =>
        supabase.from("weekly_tasks").update({ status: t.status, position: t.position }).eq("id", t.id),
      ),
    );
  }

  function handleDrop(e: React.DragEvent, boardId: string, status: Status, beforeTaskId: string | null) {
    e.preventDefault();
    e.stopPropagation();
    setDragOverCol(null);
    const taskId = e.dataTransfer.getData("text/plain");
    if (taskId) moveTask(taskId, boardId, status, beforeTaskId);
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-6">
        <p className="text-muted">Carregando…</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <button onClick={() => createBoard(new Date())} className="btn-primary">
          + Semana atual
        </button>
        <input
          type="date"
          value={newWeekDate}
          onChange={(e) => setNewWeekDate(e.target.value)}
          className="input"
        />
        <button
          onClick={() => {
            if (!newWeekDate) return;
            createBoard(new Date(newWeekDate + "T00:00:00"));
            setNewWeekDate("");
          }}
          className="btn-ghost"
          disabled={!newWeekDate}
        >
          Criar semana da data
        </button>
      </div>

      {boards.length === 0 ? (
        <p className="py-16 text-center text-muted">
          Nenhum board ainda. Crie um para a semana atual acima.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {boards.map((board) => (
            <BoardAccordion
              key={board.id}
              board={board}
              isOpen={open.has(board.id)}
              onToggle={() => toggleOpen(board.id)}
              onRename={(title) => renameBoard(board.id, title)}
              onDelete={() => deleteBoard(board)}
              tasks={tasks.filter((t) => t.board_id === board.id)}
              dragOverCol={dragOverCol}
              setDragOverCol={setDragOverCol}
              onAddTask={(title) => addTask(board.id, title)}
              onRenameTask={renameTask}
              onDeleteTask={deleteTask}
              onDrop={handleDrop}
            />
          ))}
        </div>
      )}
    </main>
  );
}

function BoardAccordion({
  board,
  isOpen,
  onToggle,
  onRename,
  onDelete,
  tasks,
  dragOverCol,
  setDragOverCol,
  onAddTask,
  onRenameTask,
  onDeleteTask,
  onDrop,
}: {
  board: BoardRow;
  isOpen: boolean;
  onToggle: () => void;
  onRename: (title: string) => void;
  onDelete: () => void;
  tasks: TaskRow[];
  dragOverCol: string | null;
  setDragOverCol: (key: string | null) => void;
  onAddTask: (title: string) => void;
  onRenameTask: (id: string, title: string) => void;
  onDeleteTask: (id: string) => void;
  onDrop: (e: React.DragEvent, boardId: string, status: Status, beforeTaskId: string | null) => void;
}) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(board.title ?? "");
  const [newTaskTitle, setNewTaskTitle] = useState("");

  const total = tasks.length;
  const done = tasks.filter((t) => t.status === "completed").length;

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="flex items-center gap-2 px-4 py-3">
        <button
          onClick={onToggle}
          className="flex flex-1 items-center gap-2 text-left"
          aria-expanded={isOpen}
        >
          <span className={`inline-block transition-transform ${isOpen ? "rotate-90" : ""}`}>▸</span>
          <span className="font-medium">{weekLabel(board.week_start)}</span>
          {editingTitle ? null : board.title ? (
            <span className="text-sm text-muted">— {board.title}</span>
          ) : null}
          {total > 0 && (
            <span className="ml-1 text-xs text-muted">
              {done}/{total} concluídas
            </span>
          )}
        </button>

        {editingTitle ? (
          <input
            autoFocus
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={() => {
              setEditingTitle(false);
              onRename(titleDraft.trim());
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                setTitleDraft(board.title ?? "");
                setEditingTitle(false);
              }
            }}
            placeholder="Nome do board (opcional)"
            className="input w-48 text-sm"
          />
        ) : (
          <button
            onClick={() => {
              setTitleDraft(board.title ?? "");
              setEditingTitle(true);
            }}
            className="btn-ghost text-xs text-muted"
            title="Renomear board"
          >
            ✎
          </button>
        )}
        <button onClick={onDelete} className="btn-ghost text-sm text-red-500" title="Apagar board">
          🗑
        </button>
      </div>

      {isOpen && (
        <div className="border-t border-line p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {STATUSES.map((status) => {
              const key = `${board.id}:${status}`;
              const colTasks = tasks
                .filter((t) => t.status === status)
                .sort((a, b) => a.position - b.position);
              return (
                <div
                  key={status}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverCol(key);
                  }}
                  onDragLeave={() => {
                    if (dragOverCol === key) setDragOverCol(null);
                  }}
                  onDrop={(e) => onDrop(e, board.id, status, null)}
                  className={`flex min-h-[8rem] flex-col gap-2 rounded-lg border bg-bg p-2 transition ${
                    dragOverCol === key ? "border-accent bg-accent-soft/40" : "border-line"
                  }`}
                >
                  <div className="flex items-center justify-between px-1 text-xs font-medium uppercase tracking-wide text-muted">
                    <span>{STATUS_LABEL[status]}</span>
                    <span>{colTasks.length}</span>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    {colTasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        onDrop={(e) => onDrop(e, board.id, status, task.id)}
                        onRename={(title) => onRenameTask(task.id, title)}
                        onDelete={() => onDeleteTask(task.id)}
                      />
                    ))}
                  </div>

                  {status === "todo" && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        onAddTask(newTaskTitle);
                        setNewTaskTitle("");
                      }}
                      className="mt-1"
                    >
                      <input
                        value={newTaskTitle}
                        onChange={(e) => setNewTaskTitle(e.target.value)}
                        placeholder="+ nova tarefa"
                        className="input w-full text-sm"
                      />
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function TaskCard({
  task,
  onDrop,
  onRename,
  onDelete,
}: {
  task: TaskRow;
  onDrop: (e: React.DragEvent) => void;
  onRename: (title: string) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(task.title);

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", task.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.stopPropagation();
        onDrop(e);
      }}
      className="group flex cursor-grab items-start gap-1 rounded-md border border-line bg-surface px-2 py-1.5 text-sm active:cursor-grabbing"
    >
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
          className="input flex-1 py-0.5 text-sm"
        />
      ) : (
        <button onDoubleClick={() => setEditing(true)} className="flex-1 text-left">
          {task.title}
        </button>
      )}
      <button
        onClick={onDelete}
        className="text-xs text-muted opacity-0 transition group-hover:opacity-100 hover:text-red-500"
        aria-label="Remover tarefa"
      >
        ×
      </button>
    </div>
  );
}
