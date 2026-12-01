export type CalendarEvent = {
  id: string;
  title: string;
  start: string;
  allDay: boolean;
  link?: string;
};

type GEvent = {
  id: string;
  summary?: string;
  start?: { dateTime?: string; date?: string };
  htmlLink?: string;
};

export async function getUpcomingEvents(accessToken: string): Promise<CalendarEvent[]> {
  const params = new URLSearchParams({
    timeMin: new Date().toISOString(),
    maxResults: "5",
    singleEvents: "true",
    orderBy: "startTime",
  });
  const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error("falha ao ler a agenda");
  const data = await res.json();
  return ((data.items ?? []) as GEvent[]).map((e) => ({
    id: e.id,
    title: e.summary || "(sem título)",
    start: e.start?.dateTime || e.start?.date || "",
    allDay: !e.start?.dateTime,
    link: e.htmlLink,
  }));
}
