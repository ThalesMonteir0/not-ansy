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

async function getCalendarEvents(accessToken: string, cal: GCalendar): Promise<CalendarEvent[]> {
  const params = new URLSearchParams({
    timeMin: new Date().toISOString(),
    maxResults: String(MAX_RESULTS),
    singleEvents: "true",
    orderBy: "startTime",
  });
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

export async function getUpcomingEvents(accessToken: string): Promise<CalendarEvent[]> {
  const calendars = await listCalendars(accessToken);
  const lists = await Promise.all(calendars.map((c) => getCalendarEvents(accessToken, c)));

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
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())
    .slice(0, MAX_RESULTS);
}
