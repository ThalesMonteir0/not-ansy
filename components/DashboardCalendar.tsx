"use client";

import { useEffect, useMemo, useState } from "react";
import Icon from "@/components/Icon";
import { createClient } from "@/lib/supabase/client";

type Ev = { id: string; title: string; start: string; allDay: boolean };

const WEEKDAYS = ["S", "T", "Q", "Q", "S", "S", "D"];

function pad2(n: number) {
  return String(n).padStart(2, "0");
}
function iso(y: number, m: number, d: number) {
  return `${y}-${pad2(m + 1)}-${pad2(d)}`;
}
function localISO(d: Date) {
  return iso(d.getFullYear(), d.getMonth(), d.getDate());
}

export default function DashboardCalendar() {
  const supabase = useMemo(() => createClient(), []);
  const now = new Date();
  const todayISO = localISO(now);
  const [cursor, setCursor] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [selected, setSelected] = useState(todayISO);
  const [entryDays, setEntryDays] = useState<Set<string>>(new Set());
  const [events, setEvents] = useState<Ev[]>([]);

  useEffect(() => {
    let cancelled = false;
    const start = new Date(cursor.y, cursor.m, 1);
    const end = new Date(cursor.y, cursor.m + 1, 1);
    (async () => {
      const [{ data }, evRes] = await Promise.all([
        supabase
          .from("entries")
          .select("entry_date")
          .gte("entry_date", localISO(start))
          .lt("entry_date", localISO(end)),
        fetch(`/api/google/events?from=${start.toISOString()}&to=${end.toISOString()}`)
          .then((r) => r.json())
          .catch(() => null),
      ]);
      if (cancelled) return;
      setEntryDays(new Set((data ?? []).map((r: { entry_date: string }) => r.entry_date)));
      setEvents(evRes?.events ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, cursor]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, Ev[]>();
    events.forEach((e) => {
      const key = e.allDay ? e.start : localISO(new Date(e.start));
      map.set(key, [...(map.get(key) ?? []), e]);
    });
    return map;
  }, [events]);

  const first = new Date(cursor.y, cursor.m, 1);
  const lead = (first.getDay() + 6) % 7; // semana começa na segunda
  const daysInMonth = new Date(cursor.y, cursor.m + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  function shift(delta: number) {
    const d = new Date(cursor.y, cursor.m + delta, 1);
    setCursor({ y: d.getFullYear(), m: d.getMonth() });
  }

  const title = first.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const selEvents = eventsByDay.get(selected) ?? [];
  const selEntry = entryDays.has(selected);
  const selLabel =
    selected === todayISO
      ? "Hoje"
      : new Date(`${selected}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });

  return (
    <div className="flex h-full flex-col rounded-xl border border-line bg-surface p-5">
      <div className="mb-3 flex items-center justify-between">
        <button onClick={() => shift(-1)} className="btn-ghost" aria-label="Mês anterior">
          <Icon name="chevronLeft" size={16} />
        </button>
        <h2 className="text-sm font-medium capitalize">{title}</h2>
        <button onClick={() => shift(1)} className="btn-ghost" aria-label="Próximo mês">
          <Icon name="chevron" size={16} />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-y-1 text-center">
        {WEEKDAYS.map((w, i) => (
          <span key={i} className="pb-1 text-xs text-muted">
            {w}
          </span>
        ))}
        {cells.map((d, i) => {
          if (d === null) return <span key={`b${i}`} />;
          const key = iso(cursor.y, cursor.m, d);
          const isToday = key === todayISO;
          const isSel = key === selected;
          const hasEv = eventsByDay.has(key);
          const hasEntry = entryDays.has(key);
          return (
            <button
              key={key}
              onClick={() => setSelected(key)}
              aria-label={`Dia ${d}`}
              aria-pressed={isSel}
              className={`mx-auto flex h-9 w-9 flex-col items-center justify-center rounded-full text-sm transition-colors ${
                isToday
                  ? "bg-accent font-medium text-on-accent"
                  : isSel
                    ? "bg-accent-soft font-medium"
                    : "hover:bg-hover"
              }`}
            >
              <span className="num leading-none">{d}</span>
              <span className="mt-0.5 flex h-1 gap-0.5">
                {hasEv && <i className={`h-1 w-1 rounded-full ${isToday ? "bg-on-accent" : "bg-accent"}`} />}
                {hasEntry && <i className={`h-1 w-1 rounded-full ${isToday ? "bg-on-accent/60" : "bg-muted"}`} />}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex gap-3 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <i className="h-1.5 w-1.5 rounded-full bg-accent" /> Agenda
        </span>
        <span className="flex items-center gap-1.5">
          <i className="h-1.5 w-1.5 rounded-full bg-muted" /> Diário
        </span>
      </div>

      <div className="mt-3 rounded-lg bg-bg px-3 py-2 text-sm">
        <p className="text-muted">
          {selLabel} · {selEvents.length} {selEvents.length === 1 ? "evento" : "eventos"}
          {selEntry ? " · 1 entrada no diário" : ""}
        </p>
        {selEvents.slice(0, 3).map((e) => (
          <p key={e.id} className="mt-1 truncate">
            {!e.allDay && (
              <span className="num mr-2 text-xs text-muted">
                {new Date(e.start).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
              </span>
            )}
            {e.title}
          </p>
        ))}
      </div>
    </div>
  );
}
