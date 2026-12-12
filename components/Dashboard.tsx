"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import DashboardWeather from "@/components/DashboardWeather";
import DashboardSleepChart, { type SleepDay } from "@/components/DashboardSleepChart";
import DashboardQuickLinks from "@/components/DashboardQuickLinks";
import DashboardGoogle from "@/components/DashboardGoogle";
import DashboardBanner, { type BannerSummary } from "@/components/DashboardBanner";
import DashboardCalendar from "@/components/DashboardCalendar";
import DashboardTrending from "@/components/DashboardTrending";

const STATUS_LABEL: Record<string, string> = {
  quero: "na fila",
  andamento: "em andamento",
  concluido: "concluídos",
};
const TASK_LABEL: Record<string, string> = { todo: "a fazer", doing: "fazendo", completed: "concluídas" };

function pad2(n: number) {
  return String(n).padStart(2, "0");
}
function toISODate(d: Date) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function mondayOf(date: Date) {
  const d = new Date(date);
  const diff = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

type DiarioSummary = { total: number; latestTitle: string | null; latestDate: string | null };
type AcervoSummary = Record<string, number>;
type SemanaSummary = { weekLabel: string; hasBoard: boolean; counts: Record<string, number> };
type HabitosSummary = { total: number; doneToday: number; sleepToday: number | null };

function TabCard({
  title,
  href,
  children,
}: {
  title: string;
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="flex flex-col gap-1 rounded-xl border border-line bg-surface p-5 transition-colors hover:border-accent"
    >
      <h2 className="text-sm font-medium text-muted">{title}</h2>
      {children}
    </Link>
  );
}

export default function Dashboard() {
  const supabase = useMemo(() => createClient(), []);
  const [diario, setDiario] = useState<DiarioSummary | null>(null);
  const [acervo, setAcervo] = useState<AcervoSummary | null>(null);
  const [semana, setSemana] = useState<SemanaSummary | null>(null);
  const [habitos, setHabitos] = useState<HabitosSummary | null>(null);
  const [sleepDays, setSleepDays] = useState<SleepDay[]>([]);

  useEffect(() => {
    (async () => {
      const today = new Date();
      const todayISO = toISODate(today);
      const weekStartISO = toISODate(mondayOf(today));
      const sevenDaysAgo = new Date(today);
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
      const sevenDaysAgoISO = toISODate(sevenDaysAgo);

      const [
        { count: entriesTotal },
        { data: latestEntry },
        { data: libraryStatuses },
        { data: board },
        { data: habits },
        { data: todayChecks },
        { data: todayDay },
        { data: sleepRows },
      ] = await Promise.all([
        supabase.from("entries").select("id", { count: "exact", head: true }),
        supabase.from("entries").select("title, entry_date").order("entry_date", { ascending: false }).limit(1),
        supabase.from("library_items").select("status"),
        supabase.from("weekly_boards").select("id, title").eq("week_start", weekStartISO).maybeSingle(),
        supabase.from("habit_tracker_habits").select("*").eq("archived", false),
        supabase.from("habit_tracker_checks").select("habit_id").eq("date", todayISO).eq("checked", true),
        supabase.from("habit_tracker_days").select("sleep_hours").eq("date", todayISO).maybeSingle(),
        supabase
          .from("habit_tracker_days")
          .select("date, sleep_hours")
          .gte("date", sevenDaysAgoISO)
          .lte("date", todayISO),
      ]);

      setDiario({
        total: entriesTotal ?? 0,
        latestTitle: latestEntry?.[0]?.title ?? null,
        latestDate: latestEntry?.[0]?.entry_date ?? null,
      });

      const acervoCounts: AcervoSummary = {};
      (libraryStatuses ?? []).forEach((row: { status: string }) => {
        acervoCounts[row.status] = (acervoCounts[row.status] ?? 0) + 1;
      });
      setAcervo(acervoCounts);

      let taskCounts: Record<string, number> = { todo: 0, doing: 0, completed: 0 };
      if (board) {
        const { data: tasks } = await supabase.from("weekly_tasks").select("status").eq("board_id", board.id);
        taskCounts = { todo: 0, doing: 0, completed: 0 };
        (tasks ?? []).forEach((t: { status: string }) => {
          taskCounts[t.status] = (taskCounts[t.status] ?? 0) + 1;
        });
      }
      const weekEnd = new Date(mondayOf(today));
      weekEnd.setDate(weekEnd.getDate() + 6);
      const fmt = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
      setSemana({
        weekLabel: `${fmt(mondayOf(today))} a ${fmt(weekEnd)}`,
        hasBoard: !!board,
        counts: taskCounts,
      });

      setHabitos({
        // hábitos de dias úteis não valem no fim de semana
        total: (habits ?? []).filter(
          (h: { schedule?: string | null }) => h.schedule !== "weekdays" || (today.getDay() !== 0 && today.getDay() !== 6),
        ).length,
        doneToday: todayChecks?.length ?? 0,
        sleepToday: todayDay?.sleep_hours ?? null,
      });

      const sleepMap = new Map<string, number | null>();
      (sleepRows ?? []).forEach((r: { date: string; sleep_hours: number | null }) => {
        sleepMap.set(r.date, r.sleep_hours);
      });
      const days: SleepDay[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const iso = toISODate(d);
        days.push({ date: iso, hours: sleepMap.get(iso) ?? null });
      }
      setSleepDays(days);
    })();
  }, [supabase]);

  const bannerSummary: BannerSummary = {
    pendingTasks: semana ? (semana.counts.todo ?? 0) + (semana.counts.doing ?? 0) : null,
    habitsDone: habitos?.doneToday ?? null,
    habitsTotal: habitos?.total ?? null,
    diaryTotal: diario?.total ?? null,
  };

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <DashboardBanner summary={bannerSummary} />

      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <DashboardWeather />
        <Suspense fallback={null}>
          <DashboardGoogle />
        </Suspense>
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 [&>div]:h-full">
          <DashboardSleepChart days={sleepDays} />
        </div>
        <DashboardCalendar />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <DashboardTrending />
        </div>
        <DashboardQuickLinks />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <TabCard title="Diário" href="/diario">
          {diario ? (
            <>
              <p className="num text-2xl font-medium">{diario.total}</p>
              <p className="text-sm text-muted">
                {diario.latestTitle
                  ? `Última: ${diario.latestTitle || "(sem título)"}${
                      diario.latestDate ? ` · ${new Date(`${diario.latestDate}T00:00:00`).toLocaleDateString("pt-BR")}` : ""
                    }`
                  : "Nenhuma entrada ainda"}
              </p>
            </>
          ) : (
            <p className="text-sm text-muted">Carregando…</p>
          )}
        </TabCard>

        <TabCard title="Acervo" href="/acervo">
          {acervo ? (
            <p className="text-sm text-muted">
              {Object.keys(acervo).length === 0
                ? "Nenhum item ainda"
                : Object.entries(acervo)
                    .map(([status, n]) => `${n} ${STATUS_LABEL[status] ?? status}`)
                    .join(" · ")}
            </p>
          ) : (
            <p className="text-sm text-muted">Carregando…</p>
          )}
        </TabCard>

        <TabCard title="Organização Semanal" href="/semana">
          {semana ? (
            <>
              <p className="text-sm text-muted">{semana.weekLabel}</p>
              <p className="text-sm text-muted">
                {semana.hasBoard
                  ? Object.entries(semana.counts)
                      .map(([status, n]) => `${n} ${TASK_LABEL[status] ?? status}`)
                      .join(" · ")
                  : "Nenhum board para esta semana"}
              </p>
            </>
          ) : (
            <p className="text-sm text-muted">Carregando…</p>
          )}
        </TabCard>

        <TabCard title="Hábitos" href="/habitos">
          {habitos ? (
            <>
              <p className="num text-2xl font-medium">
                {habitos.doneToday}/{habitos.total}
              </p>
              <p className="text-sm text-muted">
                concluídos hoje{habitos.sleepToday != null ? ` · ${habitos.sleepToday}h de sono` : ""}
              </p>
            </>
          ) : (
            <p className="text-sm text-muted">Carregando…</p>
          )}
        </TabCard>
      </div>
    </main>
  );
}
