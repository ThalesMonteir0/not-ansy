const WEEKDAY_ABBR = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export type SleepDay = {
  date: string; // YYYY-MM-DD
  hours: number | null;
};

const CHART_H = 160;
const MAX_HOURS = 10;
const GOAL_HOURS = 8;

export default function DashboardSleepChart({ days }: { days: SleepDay[] }) {
  const logged = days.filter((d) => d.hours != null) as { date: string; hours: number }[];
  const hasAny = logged.length > 0;
  const avg = hasAny ? logged.reduce((sum, d) => sum + d.hours, 0) / logged.length : null;
  const lastDate = days[days.length - 1]?.date;

  return (
    <div className="rounded-xl border border-line bg-surface p-5">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-medium text-muted">Sono da semana</h2>
        {avg != null && (
          <p className="num text-sm text-muted">
            média <span className="font-medium text-fg">{avg.toFixed(1).replace(".", ",")}h</span> por noite
          </p>
        )}
      </div>
      {!hasAny ? (
        <p className="text-sm text-muted">Sem registros de sono nos últimos 7 dias.</p>
      ) : (
        <div className="relative">
          <div
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-line"
            style={{ bottom: 40 + Math.round((GOAL_HOURS / MAX_HOURS) * CHART_H) }}
            aria-hidden
          >
            <span className="num absolute -top-5 right-0 text-xs text-muted">meta {GOAL_HOURS}h</span>
          </div>
          <div className="flex items-end gap-3">
            {days.map((d) => {
              const weekday = WEEKDAY_ABBR[new Date(`${d.date}T00:00:00`).getDay()];
              const barH =
                d.hours != null ? Math.max(6, Math.round((d.hours / MAX_HOURS) * CHART_H)) : 0;
              const isToday = d.date === lastDate;
              return (
                <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
                  <div className="flex items-end" style={{ height: CHART_H }}>
                    {d.hours != null ? (
                      <div
                        className={`w-6 rounded-t-[6px] sm:w-9 ${isToday ? "bg-accent" : "bg-fg/15"}`}
                        style={{ height: barH }}
                        title={`${weekday}: ${d.hours}h de sono`}
                      />
                    ) : (
                      <div className="h-[2px] w-6 rounded-full bg-line sm:w-9" />
                    )}
                  </div>
                  <span className="num text-xs text-fg-2">{d.hours != null ? `${d.hours}h` : "–"}</span>
                  <span className={`text-xs ${isToday ? "font-medium text-fg" : "text-muted"}`}>{weekday}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
