"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type HabitKind = "build" | "avoid";

type HabitRow = {
  id: string;
  name: string;
  kind: HabitKind;
  position: number;
  archived: boolean;
};

type CheckRow = {
  id: string;
  habit_id: string;
  date: string; // YYYY-MM-DD
  checked: boolean;
};

type DayRow = {
  id: string;
  date: string; // YYYY-MM-DD
  note: string | null;
  sleep_hours: number | null;
};

const MONTH_NAMES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
const WEEKDAY_ABBR = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const SLEEP_OPTIONS = [2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7];

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function isoDate(year: number, month: number, day: number) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function daysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

export default function HabitTracker() {
  const supabase = useMemo(() => createClient(), []);
  const today = useMemo(() => new Date(), []);
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth() + 1;
  const todayISO = useMemo(
    () => isoDate(currentYear, currentMonth, today.getDate()),
    [currentYear, currentMonth, today],
  );

  const YEARS = useMemo(
    () => Array.from({ length: 9 }, (_, i) => currentYear - 7 + i),
    [currentYear],
  );

  const [year, setYear] = useState(currentYear);
  const [month, setMonth] = useState(currentMonth);
  const [habits, setHabits] = useState<HabitRow[]>([]);
  const [checks, setChecks] = useState<CheckRow[]>([]);
  const [days, setDays] = useState<DayRow[]>([]);
  const [loadingHabits, setLoadingHabits] = useState(true);
  const [loadingMonth, setLoadingMonth] = useState(true);
  const [newBuildName, setNewBuildName] = useState("");
  const [newAvoidName, setNewAvoidName] = useState("");

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("habit_tracker_habits")
        .select("*")
        .order("kind", { ascending: true })
        .order("position", { ascending: true });
      setHabits(data ?? []);
      setLoadingHabits(false);
    })();
  }, [supabase]);

  useEffect(() => {
    (async () => {
      setLoadingMonth(true);
      const monthStart = isoDate(year, month, 1);
      const monthEnd = isoDate(year, month, daysInMonth(year, month));
      const [{ data: checkData }, { data: dayData }] = await Promise.all([
        supabase.from("habit_tracker_checks").select("*").gte("date", monthStart).lte("date", monthEnd),
        supabase.from("habit_tracker_days").select("*").gte("date", monthStart).lte("date", monthEnd),
      ]);
      setChecks(checkData ?? []);
      setDays(dayData ?? []);
      setLoadingMonth(false);
    })();
  }, [supabase, year, month]);

  const buildHabits = habits.filter((h) => h.kind === "build" && !h.archived);
  const avoidHabits = habits.filter((h) => h.kind === "avoid" && !h.archived);
  const numDays = daysInMonth(year, month);
  const dayList = Array.from({ length: numDays }, (_, i) => i + 1);

  async function addHabit(kind: HabitKind, name: string) {
    const t = name.trim();
    if (!t) return;
    const count = habits.filter((h) => h.kind === kind).length;
    const { data, error } = await supabase
      .from("habit_tracker_habits")
      .insert({ name: t, kind, position: count })
      .select()
      .single();
    if (error) return alert(error.message);
    setHabits((list) => [...list, data]);
  }

  async function archiveHabit(habit: HabitRow) {
    if (!confirm(`Arquivar o hábito "${habit.name}"? O histórico marcado continua salvo.`)) return;
    setHabits((list) => list.map((h) => (h.id === habit.id ? { ...h, archived: true } : h)));
    await supabase.from("habit_tracker_habits").update({ archived: true }).eq("id", habit.id);
  }

  function getCheck(habitId: string, date: string) {
    return checks.find((c) => c.habit_id === habitId && c.date === date)?.checked ?? false;
  }

  async function toggleCheck(habitId: string, date: string) {
    const next = !getCheck(habitId, date);
    setChecks((list) => {
      const idx = list.findIndex((c) => c.habit_id === habitId && c.date === date);
      if (idx === -1) return [...list, { id: `${habitId}:${date}`, habit_id: habitId, date, checked: next }];
      const copy = [...list];
      copy[idx] = { ...copy[idx], checked: next };
      return copy;
    });
    const { data, error } = await supabase
      .from("habit_tracker_checks")
      .upsert({ habit_id: habitId, date, checked: next }, { onConflict: "habit_id,date" })
      .select()
      .single();
    if (error) return alert(error.message);
    setChecks((list) => {
      const idx = list.findIndex((c) => c.habit_id === habitId && c.date === date);
      if (idx === -1) return [...list, data];
      const copy = [...list];
      copy[idx] = data;
      return copy;
    });
  }

  function getDay(date: string) {
    return days.find((d) => d.date === date);
  }

  async function saveNote(date: string, note: string) {
    const existing = getDay(date);
    setDays((list) => {
      const idx = list.findIndex((d) => d.date === date);
      if (idx === -1) return [...list, { id: date, date, note, sleep_hours: null }];
      const copy = [...list];
      copy[idx] = { ...copy[idx], note };
      return copy;
    });
    const { data, error } = await supabase
      .from("habit_tracker_days")
      .upsert({ date, note, sleep_hours: existing?.sleep_hours ?? null }, { onConflict: "user_id,date" })
      .select()
      .single();
    if (error) return alert(error.message);
    setDays((list) => {
      const idx = list.findIndex((d) => d.date === date);
      if (idx === -1) return [...list, data];
      const copy = [...list];
      copy[idx] = data;
      return copy;
    });
  }

  async function saveSleep(date: string, hours: number | null) {
    const existing = getDay(date);
    setDays((list) => {
      const idx = list.findIndex((d) => d.date === date);
      if (idx === -1) return [...list, { id: date, date, note: null, sleep_hours: hours }];
      const copy = [...list];
      copy[idx] = { ...copy[idx], sleep_hours: hours };
      return copy;
    });
    const { data, error } = await supabase
      .from("habit_tracker_days")
      .upsert({ date, note: existing?.note ?? null, sleep_hours: hours }, { onConflict: "user_id,date" })
      .select()
      .single();
    if (error) return alert(error.message);
    setDays((list) => {
      const idx = list.findIndex((d) => d.date === date);
      if (idx === -1) return [...list, data];
      const copy = [...list];
      copy[idx] = data;
      return copy;
    });
  }

  if (loadingHabits) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-6">
        <p className="text-muted">Carregando…</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="input">
          {YEARS.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="input">
          {MONTH_NAMES.map((m, i) => (
            <option key={m} value={i + 1}>{m}</option>
          ))}
        </select>
        <button
          onClick={() => {
            setYear(currentYear);
            setMonth(currentMonth);
          }}
          className="btn-ghost text-sm"
        >
          Mês atual
        </button>
      </div>

      <div className="mb-4 flex flex-wrap gap-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addHabit("build", newBuildName);
            setNewBuildName("");
          }}
          className="flex items-center gap-2"
        >
          <input
            value={newBuildName}
            onChange={(e) => setNewBuildName(e.target.value)}
            placeholder="+ novo hábito"
            className="input text-sm"
          />
          <button type="submit" className="btn-ghost text-sm" disabled={!newBuildName.trim()}>
            Adicionar
          </button>
        </form>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addHabit("avoid", newAvoidName);
            setNewAvoidName("");
          }}
          className="flex items-center gap-2"
        >
          <input
            value={newAvoidName}
            onChange={(e) => setNewAvoidName(e.target.value)}
            placeholder="+ novo vício a evitar"
            className="input text-sm"
          />
          <button type="submit" className="btn-ghost text-sm" disabled={!newAvoidName.trim()}>
            Adicionar
          </button>
        </form>
      </div>

      {loadingMonth ? (
        <p className="text-muted">Carregando…</p>
      ) : (
        <>
          {buildHabits.length === 0 && avoidHabits.length === 0 && (
            <p className="mb-3 text-sm text-muted">
              Nenhum hábito cadastrado ainda. Adicione um acima para começar a marcar os dias.
            </p>
          )}

          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full min-w-max border-collapse text-sm">
              <thead>
                <tr className="border-b border-line">
                  <th rowSpan={2} className="sticky left-0 z-10 bg-surface px-2 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted">
                    Dia
                  </th>
                  <th rowSpan={2} className="px-2 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted">
                    Nota memorável
                  </th>
                  {buildHabits.length > 0 && (
                    <th colSpan={buildHabits.length} className="px-2 py-1 text-center text-xs font-medium uppercase tracking-wide text-muted">
                      Hábitos
                    </th>
                  )}
                  {avoidHabits.length > 0 && (
                    <th
                      colSpan={avoidHabits.length}
                      className="border-l border-line px-2 py-1 text-center text-xs font-medium uppercase tracking-wide text-muted"
                    >
                      Hábitos a evitar
                    </th>
                  )}
                  <th rowSpan={2} className="px-2 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted">
                    Sono (h)
                  </th>
                </tr>
                <tr className="border-b border-line">
                  {buildHabits.map((h) => (
                    <th key={h.id} className="whitespace-nowrap px-2 py-1 text-center font-normal">
                      <span className="mr-1">{h.name}</span>
                      <button
                        onClick={() => archiveHabit(h)}
                        className="text-xs text-muted hover:text-red-500"
                        title="Arquivar hábito"
                      >
                        ×
                      </button>
                    </th>
                  ))}
                  {avoidHabits.map((h, i) => (
                    <th
                      key={h.id}
                      className={`whitespace-nowrap px-2 py-1 text-center font-normal ${i === 0 ? "border-l border-line" : ""}`}
                    >
                      <span className="mr-1">{h.name}</span>
                      <button
                        onClick={() => archiveHabit(h)}
                        className="text-xs text-muted hover:text-red-500"
                        title="Arquivar hábito"
                      >
                        ×
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dayList.map((day) => {
                  const date = isoDate(year, month, day);
                  const weekday = WEEKDAY_ABBR[new Date(year, month - 1, day).getDay()];
                  const row = getDay(date);
                  return (
                    <DayRow
                      key={date}
                      date={date}
                      day={day}
                      weekday={weekday}
                      isToday={date === todayISO}
                      note={row?.note ?? ""}
                      sleepHours={row?.sleep_hours ?? null}
                      buildHabits={buildHabits}
                      avoidHabits={avoidHabits}
                      getCheck={getCheck}
                      onToggleCheck={toggleCheck}
                      onSaveNote={saveNote}
                      onSaveSleep={saveSleep}
                    />
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-6">
            <h2 className="mb-2 text-sm font-medium text-muted">
              Qualidade do sono — {MONTH_NAMES[month - 1]} de {year}
            </h2>
            <SleepChart year={year} month={month} numDays={numDays} days={days} />
          </div>
        </>
      )}
    </main>
  );
}

function DayRow({
  date,
  day,
  weekday,
  isToday,
  note,
  sleepHours,
  buildHabits,
  avoidHabits,
  getCheck,
  onToggleCheck,
  onSaveNote,
  onSaveSleep,
}: {
  date: string;
  day: number;
  weekday: string;
  isToday: boolean;
  note: string;
  sleepHours: number | null;
  buildHabits: HabitRow[];
  avoidHabits: HabitRow[];
  getCheck: (habitId: string, date: string) => boolean;
  onToggleCheck: (habitId: string, date: string) => void;
  onSaveNote: (date: string, note: string) => void;
  onSaveSleep: (date: string, hours: number | null) => void;
}) {
  const [noteDraft, setNoteDraft] = useState(note);

  return (
    <tr className={`border-b border-line ${isToday ? "bg-accent-soft/30" : ""}`}>
      <td className="sticky left-0 z-10 whitespace-nowrap bg-surface px-2 py-1 text-xs text-muted">
        {pad2(day)} {weekday}
      </td>
      <td className="px-2 py-1">
        <input
          value={noteDraft}
          onChange={(e) => setNoteDraft(e.target.value)}
          onBlur={() => {
            if (noteDraft !== note) onSaveNote(date, noteDraft);
          }}
          placeholder="algo memorável…"
          className="input w-56 text-sm"
        />
      </td>
      {buildHabits.map((h) => (
        <td key={h.id} className="px-2 py-1 text-center">
          <input
            type="checkbox"
            checked={getCheck(h.id, date)}
            onChange={() => onToggleCheck(h.id, date)}
            className="h-4 w-4 accent-[var(--accent)]"
          />
        </td>
      ))}
      {avoidHabits.map((h, i) => (
        <td key={h.id} className={`px-2 py-1 text-center ${i === 0 ? "border-l border-line" : ""}`}>
          <input
            type="checkbox"
            checked={getCheck(h.id, date)}
            onChange={() => onToggleCheck(h.id, date)}
            className="h-4 w-4 accent-[var(--accent)]"
          />
        </td>
      ))}
      <td className="px-2 py-1">
        <select
          value={sleepHours ?? ""}
          onChange={(e) => onSaveSleep(date, e.target.value === "" ? null : Number(e.target.value))}
          className="input text-sm"
        >
          <option value="">—</option>
          {SLEEP_OPTIONS.map((h) => (
            <option key={h} value={h}>{h}h</option>
          ))}
        </select>
      </td>
    </tr>
  );
}

function SleepChart({
  year,
  month,
  numDays,
  days,
}: {
  year: number;
  month: number;
  numDays: number;
  days: DayRow[];
}) {
  const [hoverDay, setHoverDay] = useState<number | null>(null);

  const points = useMemo(() => {
    return Array.from({ length: numDays }, (_, i) => {
      const day = i + 1;
      const date = isoDate(year, month, day);
      const row = days.find((d) => d.date === date);
      return { day, hours: row?.sleep_hours ?? null };
    });
  }, [year, month, numDays, days]);

  const width = Math.max(560, numDays * 24);
  const height = 220;
  const padLeft = 32;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const minH = 2;
  const maxH = 7;

  const x = (day: number) => padLeft + ((day - 1) / Math.max(1, numDays - 1)) * plotW;
  const y = (hours: number) => padTop + (1 - (hours - minH) / (maxH - minH)) * plotH;

  const segments: { day: number; hours: number }[][] = [];
  let current: { day: number; hours: number }[] = [];
  for (const p of points) {
    if (p.hours == null) {
      if (current.length) segments.push(current);
      current = [];
    } else {
      current.push({ day: p.day, hours: p.hours });
    }
  }
  if (current.length) segments.push(current);

  const gridValues = [2, 3, 4, 5, 6, 7];
  const labelStep = numDays > 20 ? 2 : 1;
  const hovered = hoverDay != null ? points.find((p) => p.day === hoverDay) : null;

  return (
    <div className="relative overflow-x-auto rounded-xl border border-line bg-surface p-3">
      <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className="block">
        {gridValues.map((v) => (
          <g key={v}>
            <line x1={padLeft} y1={y(v)} x2={width - padRight} y2={y(v)} stroke="var(--line)" strokeWidth={1} />
            <text x={padLeft - 6} y={y(v)} textAnchor="end" dominantBaseline="middle" fontSize={10} fill="var(--muted)">
              {v}h
            </text>
          </g>
        ))}
        {points.map((p) =>
          p.day === 1 || p.day === numDays || p.day % labelStep === 0 ? (
            <text key={p.day} x={x(p.day)} y={height - padBottom + 14} textAnchor="middle" fontSize={9} fill="var(--muted)">
              {p.day}
            </text>
          ) : null,
        )}
        {segments.map((seg, i) => (
          <polyline
            key={i}
            points={seg.map((p) => `${x(p.day)},${y(p.hours)}`).join(" ")}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {points
          .filter((p) => p.hours != null)
          .map((p) => (
            <circle
              key={p.day}
              cx={x(p.day)}
              cy={y(p.hours as number)}
              r={4}
              fill="var(--accent)"
              stroke="var(--surface)"
              strokeWidth={2}
              style={{ cursor: "pointer" }}
              onMouseEnter={() => setHoverDay(p.day)}
              onMouseLeave={() => setHoverDay(null)}
            />
          ))}
      </svg>
      {hovered && hovered.hours != null && (
        <div
          className="pointer-events-none absolute rounded-md border border-line bg-bg px-2 py-1 text-xs shadow-sm"
          style={{
            left: `${(x(hovered.day) / width) * 100}%`,
            top: `${(y(hovered.hours) / height) * 100}%`,
            transform: "translate(-50%, -140%)",
          }}
        >
          Dia {hovered.day}: {hovered.hours}h
        </div>
      )}
    </div>
  );
}
