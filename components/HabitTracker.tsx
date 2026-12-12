"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "@/components/Icon";
import { createClient } from "@/lib/supabase/client";

type HabitKind = "build" | "avoid";
type Schedule = "daily" | "weekdays";

type HabitRow = {
  id: string;
  name: string;
  kind: HabitKind;
  schedule?: Schedule | null; // ausente em bancos sem a migration 0008 → todos os dias
  position: number;
  archived: boolean;
  created_at: string;
};

type CheckRow = { habit_id: string; date: string; checked: boolean };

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
const WEEKDAY_ABBR = ["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"];
const SLEEP_OPTIONS = [2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7];
// uma cor por hábito, escolhidas para funcionar nos temas claro e escuro
const PALETTE = ["#e05d5d", "#7ab648", "#d8a31f", "#4f8fd8", "#a35fd1", "#2fb5a5", "#e07a3c", "#d85f9c"];

function isWeekend(iso: string) {
  const dow = new Date(`${iso}T00:00:00`).getDay();
  return dow === 0 || dow === 6;
}
// o hábito vale neste dia? (dias úteis não valem sábado e domingo)
function appliesOn(h: HabitRow, iso: string) {
  return h.schedule !== "weekdays" || !isWeekend(iso);
}

function pad2(n: number) {
  return String(n).padStart(2, "0");
}
function isoDate(year: number, month: number, day: number) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}
function toISO(d: Date) {
  return isoDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
}
function daysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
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
function weekRangeLabel(monday: Date) {
  const end = addDays(monday, 6);
  const month = (d: Date) => d.toLocaleDateString("pt-BR", { month: "long" });
  if (monday.getMonth() === end.getMonth()) return `${monday.getDate()} a ${end.getDate()} de ${month(end)}`;
  const short = (d: Date) => d.toLocaleDateString("pt-BR", { day: "numeric", month: "short" }).replace(".", "");
  return `${short(monday)} a ${short(end)}`;
}

export default function HabitTracker() {
  const supabase = useMemo(() => createClient(), []);
  const now = useMemo(() => new Date(), []);
  const todayISO = toISO(now);

  const [monday, setMonday] = useState(() => mondayOf(now));
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [selected, setSelected] = useState(todayISO);

  const [habits, setHabits] = useState<HabitRow[]>([]);
  const [checked, setChecked] = useState<Set<string>>(new Set()); // "habitId:date"
  const [days, setDays] = useState<DayRow[]>([]);
  const [loading, setLoading] = useState(true);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState<HabitKind>("build");
  const [newSchedule, setNewSchedule] = useState<Schedule>("daily");

  // hábitos e todos os checks marcados (paginado: o Supabase devolve no máximo 1000 por consulta)
  useEffect(() => {
    (async () => {
      const { data: hs } = await supabase
        .from("habit_tracker_habits")
        .select("*")
        .order("created_at", { ascending: true });
      const all: CheckRow[] = [];
      for (let from = 0; ; from += 1000) {
        const { data } = await supabase
          .from("habit_tracker_checks")
          .select("habit_id, date, checked")
          .eq("checked", true)
          .range(from, from + 999);
        all.push(...((data ?? []) as CheckRow[]));
        if (!data || data.length < 1000) break;
      }
      setHabits((hs ?? []) as HabitRow[]);
      setChecked(new Set(all.map((c) => `${c.habit_id}:${c.date}`)));
      setLoading(false);
    })();
  }, [supabase]);

  // notas e sono do mês exibido
  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("habit_tracker_days")
        .select("*")
        .gte("date", isoDate(year, month, 1))
        .lte("date", isoDate(year, month, daysInMonth(year, month)));
      setDays((data ?? []) as DayRow[]);
    })();
  }, [supabase, year, month]);

  // a cor é estável: depende da ordem de criação, contando também os arquivados
  const colorOf = useMemo(() => {
    const map = new Map<string, string>();
    habits.forEach((h, i) => map.set(h.id, PALETTE[i % PALETTE.length]));
    return (id: string) => map.get(id) ?? PALETTE[0];
  }, [habits]);

  const active = habits.filter((h) => !h.archived);
  const isDone = (habitId: string, date: string) => checked.has(`${habitId}:${date}`);

  async function toggle(habitId: string, date: string) {
    const habit = habits.find((h) => h.id === habitId);
    if (date > todayISO || (habit && !appliesOn(habit, date))) return;
    const key = `${habitId}:${date}`;
    const next = !checked.has(key);
    const apply = (value: boolean) =>
      setChecked((prev) => {
        const s = new Set(prev);
        if (value) s.add(key);
        else s.delete(key);
        return s;
      });
    apply(next);
    const { error } = await supabase
      .from("habit_tracker_checks")
      .upsert({ habit_id: habitId, date, checked: next }, { onConflict: "habit_id,date" });
    if (error) {
      apply(!next);
      alert(error.message);
    }
  }

  async function addHabit(e: React.FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    const position = habits.filter((h) => h.kind === newKind).length;
    const { data, error } = await supabase
      .from("habit_tracker_habits")
      .insert({ name, kind: newKind, schedule: newSchedule, position })
      .select()
      .single();
    if (error) return alert(error.message);
    setHabits((list) => [...list, data as HabitRow]);
    setNewName("");
    setNewSchedule("daily");
    dialogRef.current?.close();
  }

  async function archiveHabit(habit: HabitRow) {
    if (!confirm(`Arquivar o hábito "${habit.name}"? O histórico marcado continua salvo.`)) return;
    setHabits((list) => list.map((h) => (h.id === habit.id ? { ...h, archived: true } : h)));
    await supabase.from("habit_tracker_habits").update({ archived: true }).eq("id", habit.id);
  }

  // ofensiva: dias seguidos até hoje (se hoje ainda não foi marcado, conta a partir de ontem).
  // Em hábitos de dias úteis, sábado e domingo são ignorados: não somam e não quebram.
  function streakOf(habit: HabitRow) {
    let d = new Date(now);
    d.setHours(0, 0, 0, 0);
    const skip = (x: Date) => !appliesOn(habit, toISO(x));
    while (skip(d)) d = addDays(d, -1);
    if (!isDone(habit.id, toISO(d))) {
      d = addDays(d, -1);
      while (skip(d)) d = addDays(d, -1);
    }
    let n = 0;
    while (isDone(habit.id, toISO(d))) {
      n++;
      d = addDays(d, -1);
      while (skip(d)) d = addDays(d, -1);
      if (n > 5000) break;
    }
    return n;
  }

  function changeMonth(delta: number) {
    const d = new Date(year, month - 1 + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth() + 1);
    const sameAsToday = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    setSelected(sameAsToday ? todayISO : isoDate(d.getFullYear(), d.getMonth() + 1, 1));
  }

  async function saveDay(date: string, patch: { note?: string | null; sleep_hours?: number | null }) {
    const existing = days.find((d) => d.date === date);
    const merged = {
      note: existing?.note ?? null,
      sleep_hours: existing?.sleep_hours ?? null,
      ...patch,
    };
    setDays((list) => {
      const idx = list.findIndex((d) => d.date === date);
      if (idx === -1) return [...list, { id: date, date, ...merged }];
      const copy = [...list];
      copy[idx] = { ...copy[idx], ...merged };
      return copy;
    });
    const { data, error } = await supabase
      .from("habit_tracker_days")
      .upsert({ date, ...merged }, { onConflict: "user_id,date" })
      .select()
      .single();
    if (error) return alert(error.message);
    setDays((list) => list.map((d) => (d.date === date ? (data as DayRow) : d)));
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-6">
        <p className="text-muted">Carregando…</p>
      </main>
    );
  }

  const dueToday = active.filter((h) => appliesOn(h, todayISO));
  const doneToday = dueToday.filter((h) => isDone(h.id, todayISO)).length;
  const todayLabel = now.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(monday, i));

  // ---- estatísticas do mês: o total é o mês inteiro (todos os dias, ou só os dias úteis)
  const monthStartISO = isoDate(year, month, 1);
  const stats = active.map((h) => {
    let possible = 0;
    let done = 0;
    for (let d = parseDay(monthStartISO); d.getMonth() === month - 1; d = addDays(d, 1)) {
      const iso = toISO(d);
      if (!appliesOn(h, iso)) continue;
      possible++;
      if (isDone(h.id, iso)) done++;
    }
    return { habit: h, possible, done, pct: possible ? Math.round((done / possible) * 100) : null };
  });
  const totalPossible = stats.reduce((s, x) => s + x.possible, 0);
  const totalDone = stats.reduce((s, x) => s + x.done, 0);
  const monthPct = totalPossible ? Math.round((totalDone / totalPossible) * 100) : null;

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 md:px-6">
      <header className="mb-6">
        <h1 className="text-2xl font-medium tracking-[-0.01em]">Hábitos</h1>
        <p className="mt-1 text-sm capitalize text-muted">Hoje, {todayLabel}</p>
        <p className="mt-3 text-lg">
          <span className="num">{doneToday}</span> de <span className="num">{dueToday.length}</span> feitos hoje
        </p>
        <div className="mt-2 h-1.5 max-w-sm overflow-hidden rounded-full bg-hover">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-300"
            style={{ width: `${dueToday.length ? (doneToday / dueToday.length) * 100 : 0}%` }}
          />
        </div>
      </header>

      {/* ===== Semana ===== */}
      <section className="mb-4 rounded-xl border border-line bg-surface p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-base font-medium">Semana</h2>
          <div className="flex items-center gap-1">
            <button onClick={() => setMonday((m) => addDays(m, -7))} className="btn-ghost" aria-label="Semana anterior">
              <Icon name="chevronLeft" size={18} />
            </button>
            <span className="min-w-40 text-center text-sm">{weekRangeLabel(monday)}</span>
            <button onClick={() => setMonday((m) => addDays(m, 7))} className="btn-ghost" aria-label="Próxima semana">
              <Icon name="chevron" size={18} />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] border-collapse">
            <thead>
              <tr>
                <th className="w-48 pb-2" />
                {weekDays.map((d, i) => {
                  const iso = toISO(d);
                  return (
                    <th key={iso} className="pb-2 text-center font-normal">
                      <span className={`block text-[11px] ${iso === todayISO ? "font-medium text-danger" : "text-muted"}`}>
                        {WEEKDAY_ABBR[i]}
                      </span>
                      <span className={`num block text-xs ${iso === todayISO ? "font-medium text-danger" : "text-muted"}`}>
                        {d.getDate()}
                      </span>
                    </th>
                  );
                })}
                <th className="w-20 pb-2 text-center text-[11px] font-normal text-muted">OFENSIVA</th>
              </tr>
            </thead>
            <tbody>
              {active.map((h) => {
                const streak = streakOf(h);
                const color = colorOf(h.id);
                return (
                  <tr key={h.id} className="group border-t border-line">
                    <td className="py-2 pr-2">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{h.name}</p>
                          <p className="text-xs text-muted">{h.kind === "avoid" ? "Evitar" : "Construir"} · {h.schedule === "weekdays" ? "Dias úteis" : "Todos os dias"}
                          </p>
                        </div>
                        <button
                          onClick={() => archiveHabit(h)}
                          className="ml-auto text-xs text-muted opacity-0 transition-opacity hover:text-danger focus-visible:opacity-100 group-hover:opacity-100"
                          title="Arquivar hábito"
                          aria-label={`Arquivar ${h.name}`}
                        >
                          ×
                        </button>
                      </div>
                    </td>
                    {weekDays.map((d) => {
                      const iso = toISO(d);
                      const future = iso > todayISO;
                      const done = isDone(h.id, iso);
                      if (!appliesOn(h, iso)) {
                        return (
                          <td key={iso} className="py-2 text-center text-muted/50" title="Não vale no fim de semana">
                            –
                          </td>
                        );
                      }
                      return (
                        <td key={iso} className="py-2 text-center">
                          <button
                            onClick={() => toggle(h.id, iso)}
                            disabled={future}
                            role="checkbox"
                            aria-checked={done}
                            aria-label={`${h.name}, ${iso}`}
                            className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full border-2 transition-[background-color,opacity] ${
                              future ? "cursor-default border-line opacity-40" : done ? "" : "hover:bg-hover"
                            }`}
                            style={done ? { background: color, borderColor: color, color: "#fff" } : future ? undefined : { borderColor: iso === todayISO ? color : "var(--line)" }}
                          >
                            {done && <Icon name="check" size={14} />}
                          </button>
                        </td>
                      );
                    })}
                    <td className="py-2 text-center">
                      <span className={`num inline-flex items-center gap-1 text-sm ${streak > 0 ? "" : "text-muted"}`}>
                        <Icon name="flame" size={15} className={streak > 0 ? "text-danger" : ""} />
                        {streak}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {active.length === 0 && (
          <p className="py-4 text-center text-sm text-muted">Nenhum hábito ainda. Crie o primeiro abaixo.</p>
        )}

        <button
          onClick={() => dialogRef.current?.showModal()}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line py-3 text-sm text-muted transition-colors hover:bg-hover"
        >
          <Icon name="plus" size={16} />
          Novo hábito
        </button>
      </section>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        {/* ===== O mês ===== */}
        <section className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-4 flex items-start justify-between border-b border-line pb-4">
            <div>
              <h2 className="text-base font-medium">O mês</h2>
              <p className="mt-0.5 text-xs uppercase text-muted">
                {MONTH_NAMES[month - 1]} de {year}
              </p>
            </div>
            <div className="text-right">
              <p className="num text-3xl font-medium">{monthPct === null ? "—" : `${monthPct}%`}</p>
              <p className="text-xs uppercase text-muted">dos hábitos feitos</p>
            </div>
          </div>

          <ul className="flex flex-col gap-4">
            {stats.map(({ habit, possible, done, pct }) => (
              <li key={habit.id}>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex min-w-0 items-center gap-2 font-medium">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: colorOf(habit.id) }} />
                    <span className="truncate">{habit.name}</span>
                  </span>
                  <span className="num shrink-0 text-xs text-muted">
                    {done} {done === 1 ? "VEZ" : "VEZES"} <b className="ml-2 text-sm text-fg">{pct === null ? "—" : `${pct}%`}</b>
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-hover">
                  <div
                    className="h-full rounded-full transition-[width] duration-300"
                    style={{ width: `${pct ?? 0}%`, background: colorOf(habit.id) }}
                  />
                </div>
                <p className="mt-1 text-xs text-muted">
                  {done} de {possible} {possible === 1 ? "dia" : "dias"} {habit.schedule === "weekdays" ? "úteis" : "no mês"}
                </p>
              </li>
            ))}
            {stats.length === 0 && <li className="text-sm text-muted">Sem hábitos para calcular.</li>}
          </ul>
        </section>

        {/* ===== Calendário ===== */}
        <section className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-3 flex items-center justify-between">
            <button onClick={() => changeMonth(-1)} className="btn-ghost" aria-label="Mês anterior">
              <Icon name="chevronLeft" size={18} />
            </button>
            <h2 className="text-base font-medium">
              {MONTH_NAMES[month - 1]} de {year}
            </h2>
            <button onClick={() => changeMonth(1)} className="btn-ghost" aria-label="Próximo mês">
              <Icon name="chevron" size={18} />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {WEEKDAY_ABBR.map((w) => (
              <span key={w} className="pb-1 text-center text-[11px] text-muted">
                {w}
              </span>
            ))}
            {Array.from({ length: (new Date(year, month - 1, 1).getDay() + 6) % 7 }, (_, i) => (
              <span key={`b${i}`} />
            ))}
            {Array.from({ length: daysInMonth(year, month) }, (_, i) => {
              const day = i + 1;
              const iso = isoDate(year, month, day);
              const doneHabits = active.filter((h) => appliesOn(h, iso) && isDone(h.id, iso));
              const isToday = iso === todayISO;
              const isSel = iso === selected;
              return (
                <button
                  key={iso}
                  onClick={() => setSelected(iso)}
                  aria-label={`Dia ${day}`}
                  aria-pressed={isSel}
                  className={`flex min-h-14 flex-col items-start justify-between rounded-lg p-1.5 text-left transition-colors ${
                    doneHabits.length ? "bg-accent-soft" : "bg-bg"
                  } ${isSel ? "ring-1 ring-accent" : "hover:bg-hover"}`}
                >
                  <span
                    className={`num flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs ${
                      isToday ? "bg-danger font-medium text-white" : "text-fg-2"
                    }`}
                  >
                    {day}
                  </span>
                  <span className="flex flex-wrap gap-0.5">
                    {doneHabits.map((h) => (
                      <i key={h.id} className="h-1.5 w-1.5 rounded-full" style={{ background: colorOf(h.id) }} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            {active.map((h) => (
              <span key={h.id} className="flex items-center gap-1.5">
                <i className="h-2 w-2 rounded-full" style={{ background: colorOf(h.id) }} />
                {h.name}
              </span>
            ))}
          </div>
        </section>
      </div>

      {/* ===== Sono ===== */}
      <section className="rounded-xl border border-line bg-surface p-5">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-medium">Sono</h2>
            <p className="mt-0.5 text-xs uppercase text-muted">
              {MONTH_NAMES[month - 1]} de {year}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-xs text-muted">
              Dia
              <input
                type="date"
                value={selected}
                max={todayISO}
                onChange={(e) => {
                  const v = e.target.value;
                  if (!v) return;
                  setSelected(v);
                  setYear(Number(v.slice(0, 4)));
                  setMonth(Number(v.slice(5, 7)));
                }}
                className="input text-sm text-fg"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted">
              Horas de sono
              <select
                value={days.find((d) => d.date === selected)?.sleep_hours ?? ""}
                onChange={(e) => saveDay(selected, { sleep_hours: e.target.value === "" ? null : Number(e.target.value) })}
                className="input w-32 text-sm text-fg"
              >
                <option value="">—</option>
                {SLEEP_OPTIONS.map((h) => (
                  <option key={h} value={h}>
                    {h}h
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <p className="mb-2 text-xs text-muted">Escolha o dia aqui ou no calendário acima e registre as horas dormidas.</p>
        <SleepChart year={year} month={month} numDays={daysInMonth(year, month)} days={days} />
      </section>

      <dialog
        ref={dialogRef}
        onClick={(e) => e.target === e.currentTarget && dialogRef.current?.close()}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-line bg-surface p-5 text-fg backdrop:bg-black/50"
      >
        <form onSubmit={addHabit} className="flex flex-col gap-3">
          <h3 className="text-sm font-medium">Novo hábito</h3>
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nome do hábito"
            className="input text-sm"
            autoFocus
          />
          <div className="flex gap-2">
            {(["build", "avoid"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setNewKind(k)}
                className={`chip flex-1 ${newKind === k ? "chip-on" : ""}`}
              >
                {k === "build" ? "Construir" : "Evitar"}
              </button>
            ))}
          </div>
          <div>
            <p className="mb-1 text-xs text-muted">Com que frequência?</p>
            <div className="flex gap-2">
              {(
                [
                  ["daily", "Todos os dias"],
                  ["weekdays", "Só dias úteis"],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setNewSchedule(v)}
                  className={`chip flex-1 ${newSchedule === v ? "chip-on" : ""}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {newSchedule === "weekdays" && (
              <p className="mt-1 text-xs text-muted">Sábado e domingo não contam nas métricas nem quebram a ofensiva.</p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => dialogRef.current?.close()} className="btn-ghost text-sm">
              Cancelar
            </button>
            <button type="submit" className="btn-primary text-sm" disabled={!newName.trim()}>
              Adicionar
            </button>
          </div>
        </form>
      </dialog>
    </main>
  );
}

function parseDay(iso: string) {
  return new Date(`${iso}T00:00:00`);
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
    <div className="relative overflow-x-auto">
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
          className="pointer-events-none absolute rounded-lg border border-line bg-bg px-2 py-1 text-xs shadow-sm"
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
