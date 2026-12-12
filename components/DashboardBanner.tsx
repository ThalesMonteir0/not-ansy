"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Icon, { type IconName } from "@/components/Icon";
import BannerArt, { periodOfHour } from "@/components/BannerArt";
import { createClient } from "@/lib/supabase/client";

export type BannerSummary = {
  pendingTasks: number | null; // a fazer + fazendo na semana
  habitsDone: number | null;
  habitsTotal: number | null;
  diaryTotal: number | null;
};

function greeting(hour: number): { text: string; icon: IconName } {
  if (hour < 5) return { text: "Boa madrugada", icon: "moon" };
  if (hour < 12) return { text: "Bom dia", icon: "sun" };
  if (hour < 18) return { text: "Boa tarde", icon: "cloudSun" };
  return { text: "Boa noite", icon: "moon" };
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

export default function DashboardBanner({ summary }: { summary: BannerSummary }) {
  const supabase = useMemo(() => createClient(), []);
  const [name, setName] = useState<string | null>(null);
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const meta = user.user_metadata ?? {};
      const full = (meta.full_name || meta.name || user.email?.split("@")[0] || "") as string;
      setName(full.trim().split(/\s+/)[0] || null);
    })();
  }, [supabase]);

  const g = now ? greeting(now.getHours()) : null;
  const dateLabel = now
    ? now.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })
    : "";

  const parts: string[] = [];
  if (summary.pendingTasks !== null) parts.push(`${plural(summary.pendingTasks, "tarefa pendente", "tarefas pendentes")} na semana`);
  if (summary.habitsTotal !== null && summary.habitsDone !== null && summary.habitsTotal > 0)
    parts.push(`${summary.habitsDone}/${summary.habitsTotal} hábitos concluídos hoje`);
  if (summary.diaryTotal !== null) parts.push(plural(summary.diaryTotal, "entrada no diário", "entradas no diário"));

  const actions: { href: string; label: string }[] = [
    { href: "/semana", label: "Tarefa" },
    { href: "/diario", label: "Nota" },
    { href: "/habitos", label: "Hábito" },
  ];

  return (
    <section className="relative mb-4 overflow-hidden rounded-xl border border-line bg-surface p-6">
      {now && (
        <div
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-[24rem] md:block"
          style={{ maskImage: "linear-gradient(to left, black 55%, transparent)", WebkitMaskImage: "linear-gradient(to left, black 55%, transparent)" }}
        >
          <BannerArt period={periodOfHour(now.getHours())} />
        </div>
      )}
      <div className="relative">
      <p className="flex items-center gap-2 text-xs capitalize text-muted">
        {g && <Icon name={g.icon} size={14} />}
        {dateLabel}
      </p>
      <h1 className="mt-2 text-2xl font-medium tracking-[-0.01em]">
        {g?.text ?? "Olá"}
        {name ? `, ${name}` : ""}
      </h1>
      <p className="mt-2 text-sm text-muted">
        {parts.length ? `Você tem ${parts.join(", ")}.` : "Carregando seu resumo…"}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {actions.map((a) => (
          <Link key={a.href + a.label} href={a.href} className="chip inline-flex items-center gap-1.5">
            <Icon name="plus" size={14} />
            {a.label}
          </Link>
        ))}
      </div>
      </div>
    </section>
  );
}
