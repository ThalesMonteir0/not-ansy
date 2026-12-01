const WEEKDAY_ABBR = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export type SleepDay = {
  date: string; // YYYY-MM-DD
  hours: number | null;
};

const CHART_H = 110;
const MAX_HOURS = 8;

export default function DashboardSleepChart({ days }: { days: SleepDay[] }) {
  const hasAny = days.some((d) => d.hours != null);

  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <h2 className="mb-3 text-sm font-medium text-muted">Sono da semana</h2>
      {!hasAny ? (
        <p className="text-sm text-muted">Sem registros de sono nos últimos 7 dias.</p>
      ) : (
        <div className="flex items-end gap-3">
          {days.map((d) => {
            const weekday = WEEKDAY_ABBR[new Date(`${d.date}T00:00:00`).getDay()];
            const h = d.hours ?? 0;
            const barH = d.hours != null ? Math.max(6, Math.round((h / MAX_HOURS) * CHART_H)) : 0;
            return (
              <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-xs text-muted">{d.hours != null ? `${d.hours}h` : "–"}</span>
                <div className="flex items-end" style={{ height: CHART_H }}>
                  {d.hours != null ? (
                    <div
                      className="w-5 rounded-t-[4px] bg-accent sm:w-7"
                      style={{ height: barH }}
                      title={`${weekday}: ${d.hours}h de sono`}
                    />
                  ) : (
                    <div className="h-[2px] w-5 rounded-full bg-line sm:w-7" />
                  )}
                </div>
                <span className="text-xs text-muted">{weekday}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
