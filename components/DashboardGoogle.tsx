"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

type GmailData = { unreadCount: number; messages: { id: string; subject: string; from: string }[] };
type CalendarEventData = { id: string; title: string; start: string; allDay: boolean; link?: string };
type Summary = {
  connected: boolean;
  email?: string | null;
  gmail?: GmailData | null;
  calendar?: CalendarEventData[] | null;
};

function formatFrom(from: string) {
  const match = from.match(/^"?([^"<]+)"?\s*<?/);
  return match ? match[1].trim() : from;
}

function formatEventStart(ev: CalendarEventData) {
  // dia inteiro vem só com a data: lê como local para não recuar um dia (UTC)
  const d = new Date(ev.allDay ? `${ev.start}T00:00:00` : ev.start);
  if (ev.allDay) return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export default function DashboardGoogle() {
  const searchParams = useSearchParams();
  const googleStatus = searchParams.get("google");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/google/summary");
        setSummary(await res.json());
      } catch {
        setSummary({ connected: false });
      }
      setLoading(false);
    })();
  }, []);

  if (loading) {
    return (
      <>
        <div className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-sm font-medium text-muted">E-mails não lidos</h2>
          <p className="mt-2 text-sm text-muted">Carregando…</p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-sm font-medium text-muted">Próximas reuniões</h2>
          <p className="mt-2 text-sm text-muted">Carregando…</p>
        </div>
      </>
    );
  }

  if (!summary?.connected) {
    return (
      <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-5 sm:col-span-2">
        <h2 className="text-sm font-medium text-muted">Gmail e Google Calendar</h2>
        {googleStatus === "erro" && (
          <p className="text-sm text-danger">Não foi possível conectar sua conta Google. Tente novamente.</p>
        )}
        <p className="text-sm text-muted">
          Conecte sua conta Google para ver e-mails não lidos e próximas reuniões aqui.
        </p>
        <a href="/api/google/connect" className="btn-primary self-start text-sm">
          Conectar conta Google
        </a>
      </div>
    );
  }

  return (
    <>
      <div className="rounded-xl border border-line bg-surface p-5">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-medium text-muted">E-mails não lidos</h2>
          <form action="/api/google/disconnect" method="post">
            <button className="text-xs text-muted hover:text-fg" title="Desconectar conta Google">
              desconectar
            </button>
          </form>
        </div>
        {summary.gmail ? (
          <>
            <p className="num text-2xl font-medium">{summary.gmail.unreadCount}</p>
            <ul className="mt-2 flex flex-col gap-1">
              {summary.gmail.messages.map((m) => (
                <li key={m.id} className="truncate text-sm">
                  <span className="text-muted">{formatFrom(m.from)}:</span> {m.subject}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-sm text-muted">Não foi possível carregar o Gmail agora.</p>
        )}
        {summary.email && <p className="mt-2 text-xs text-muted">{summary.email}</p>}
      </div>
      <div className="rounded-xl border border-line bg-surface p-5">
        <h2 className="mb-2 text-sm font-medium text-muted">Próximas reuniões</h2>
        {summary.calendar ? (
          summary.calendar.length === 0 ? (
            <p className="text-sm text-muted">Nada agendado por enquanto.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {summary.calendar.map((ev) => (
                <li key={ev.id} className="flex justify-between gap-2 text-sm">
                  <a
                    href={ev.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="truncate text-accent"
                  >
                    {ev.title}
                  </a>
                  <span className="shrink-0 text-muted">{formatEventStart(ev)}</span>
                </li>
              ))}
            </ul>
          )
        ) : (
          <p className="text-sm text-muted">Não foi possível carregar a agenda agora.</p>
        )}
      </div>
    </>
  );
}
