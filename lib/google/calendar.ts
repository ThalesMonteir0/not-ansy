export type CalendarEvent = {
  id: string;
  title: string;
  start: string;
  allDay: boolean;
  link?: string;
  calendar?: string;
};

type GEvent = {
  id: string;
  summary?: string;
  start?: { dateTime?: string; date?: string };
  htmlLink?: string;
};

type GCalendar = {
  id: string;
  summary?: string;
  summaryOverride?: string;
  selected?: boolean;
  accessRole?: string;
};

const MAX_RESULTS = 5;

async function listCalendars(accessToken: string): Promise<GCalendar[]> {
  const res = await fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=freeBusyReader", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error("falha ao listar agendas");
  const data = await res.json();
  // "selected" = agendas marcadas como visíveis no Google Agenda do usuário
  return ((data.items ?? []) as GCalendar[]).filter((c) => c.selected);
}

type Range = { timeMin: string; timeMax?: string; max: number };

async function getCalendarEvents(accessToken: string, cal: GCalendar, range: Range): Promise<CalendarEvent[]> {
  const params = new URLSearchParams({
    timeMin: range.timeMin,
    maxResults: String(range.max),
    singleEvents: "true",
    orderBy: "startTime",
  });
  if (range.timeMax) params.set("timeMax", range.timeMax);
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal.id)}/events?${params}`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!res.ok) return []; // uma agenda com problema não derruba as outras
  const data = await res.json();
  return ((data.items ?? []) as GEvent[]).map((e) => ({
    id: `${cal.id}:${e.id}`,
    title: e.summary || "(sem título)",
    start: e.start?.dateTime || e.start?.date || "",
    allDay: !e.start?.dateTime,
    link: e.htmlLink,
    calendar: cal.summaryOverride || cal.summary,
  }));
}

// eventos de dia inteiro vêm só com a data ("2026-12-13"): lê como meia-noite local, não UTC
function startMs(e: CalendarEvent) {
  return new Date(e.allDay ? `${e.start}T00:00:00` : e.start).getTime();
}

async function collect(accessToken: string, range: Range): Promise<CalendarEvent[]> {
  const calendars = await listCalendars(accessToken);
  const lists = await Promise.all(calendars.map((c) => getCalendarEvents(accessToken, c, range)));

  // o mesmo evento pode aparecer em duas agendas (convite compartilhado): deduplica por link
  const seen = new Set<string>();
  return lists
    .flat()
    .filter((e) => {
      const key = e.link || e.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => startMs(a) - startMs(b));
}

export async function getUpcomingEvents(accessToken: string): Promise<CalendarEvent[]> {
  const now = Date.now();
  // O Google devolve também eventos que já começaram mas ainda não terminaram (multi-dia),
  // então busca uma folga por agenda e filtra pelo horário de início: só do momento atual em diante.
  const events = await collect(accessToken, { timeMin: new Date(now).toISOString(), max: 30 });
  return events.filter((e) => startMs(e) >= now).slice(0, MAX_RESULTS);
}

export function getEventsInRange(accessToken: string, timeMin: string, timeMax: string): Promise<CalendarEvent[]> {
  return collect(accessToken, { timeMin, timeMax, max: 250 });
}
