"use client";

import Link from "next/link";
import Icon, { type IconName } from "@/components/Icon";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const ITEMS: { href: string; label: string; icon: IconName }[] = [
  { href: "/dashboard", label: "Dashboard", icon: "home" },
  { href: "/diario", label: "Diário", icon: "book" },
  { href: "/acervo", label: "Acervo", icon: "library" },
  { href: "/semana", label: "Organização Semanal", icon: "kanban" },
  { href: "/habitos", label: "Hábitos", icon: "flame" },
];

export default function Nav() {
  const path = usePathname();
  const router = useRouter();
  const [theme, setTheme] = useState<"light" | "dark" | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("theme") as "light" | "dark" | null;
      if (saved) setTheme(saved);
    } catch {}
  }, []);

  // fecha o menu ao navegar (mobile)
  useEffect(() => setOpen(false), [path]);

  function toggleTheme() {
    const isDark =
      theme === "dark" ||
      (!theme && window.matchMedia("(prefers-color-scheme: dark)").matches);
    const next = isDark ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {}
  }

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  if (path.startsWith("/login")) return null;

  const itemClass = (active: boolean) =>
    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
      active ? "bg-accent-soft font-medium" : "text-muted hover:bg-hover"
    }`;

  return (
    <>
      {/* barra superior só no mobile */}
      <header className="sticky top-0 z-30 flex h-[var(--topbar)] items-center gap-2 border-b border-line bg-bg/90 px-4 backdrop-blur md:hidden">
        <button onClick={() => setOpen(true)} className="btn-ghost" aria-label="Abrir menu">
          <Icon name="menu" size={20} />
        </button>
        <span className="font-medium">not-ansy</span>
      </header>

      {open && (
        <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={() => setOpen(false)} aria-hidden="true" />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[var(--sidebar)] flex-col border-r border-line bg-surface p-3 transition-transform duration-200 md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
        style={{ transitionTimingFunction: "var(--ease)" }}
      >
        <div className="mb-4 flex items-center justify-between px-3 pt-1">
          <span className="font-medium">not-ansy</span>
          <button onClick={() => setOpen(false)} className="btn-ghost md:hidden" aria-label="Fechar menu">
            <Icon name="x" size={18} />
          </button>
        </div>

        <nav className="flex flex-col gap-1">
          {ITEMS.map((it) => (
            <Link key={it.href} href={it.href} className={itemClass(path.startsWith(it.href))}>
              <Icon name={it.icon} size={18} />
              {it.label}
            </Link>
          ))}
          <a
            href="https://finance-go-react.vercel.app/"
            target="_blank"
            rel="noopener noreferrer"
            className={itemClass(false)}
          >
            <Icon name="wallet" size={18} />
            Financeiro
            <Icon name="external" size={14} className="ml-auto" />
          </a>
        </nav>

        <div className="mt-auto flex flex-col gap-1 border-t border-line pt-3">
          <button onClick={toggleTheme} className={itemClass(false)}>
            <Icon name="theme" size={18} />
            Alternar tema
          </button>
          <button onClick={signOut} className={itemClass(false)}>
            <Icon name="logout" size={18} />
            Sair
          </button>
        </div>
      </aside>
    </>
  );
}
