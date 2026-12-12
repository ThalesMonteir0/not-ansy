"use client";

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";

type Item = { id: string; title: string; url: string; source?: string; meta?: string };

const STORAGE_KEY = "trending-niches";
const SUGGESTIONS = ["Tecnologia", "Mercado de programação", "Inteligência artificial", "Startups"];

// abas fixas + nichos do usuário ("n:<termo>")
const BASE_TABS = [
  { id: "news", label: "Notícias" },
  { id: "trends", label: "Buscas em alta" },
];

function endpoint(tab: string) {
  if (tab.startsWith("n:")) return `/api/trending?tab=news&q=${encodeURIComponent(tab.slice(2))}`;
  return `/api/trending?tab=${tab}`;
}

export default function DashboardTrending() {
  const [niches, setNiches] = useState<string[]>([]);
  const [tab, setTab] = useState("news");
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [cache, setCache] = useState<Record<string, Item[]>>({});
  const [error, setError] = useState<Record<string, string>>({});

  // nichos ficam salvos neste navegador
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
      if (Array.isArray(saved)) setNiches(saved.filter((x) => typeof x === "string"));
    } catch {}
  }, []);

  function persist(next: string[]) {
    setNiches(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }

  function addNiche(raw: string) {
    const term = raw.trim().slice(0, 80);
    if (!term) return;
    const existing = niches.find((n) => n.toLowerCase() === term.toLowerCase());
    if (!existing) persist([...niches, term]);
    setTab(`n:${existing ?? term}`);
    setDraft("");
    setAdding(false);
  }

  function removeNiche(term: string) {
    persist(niches.filter((n) => n !== term));
    if (tab === `n:${term}`) setTab("news");
  }

  useEffect(() => {
    if (cache[tab] || error[tab]) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(endpoint(tab));
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error);
        setCache((c) => ({ ...c, [tab]: data.items }));
      } catch (e) {
        if (!cancelled) setError((er) => ({ ...er, [tab]: e instanceof Error && e.message ? e.message : "Falha ao carregar" }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tab, cache, error]);

  const list = cache[tab];
  const tabs = [...BASE_TABS, ...niches.map((n) => ({ id: `n:${n}`, label: n }))];
  const isNiche = tab.startsWith("n:");

  return (
    <div className="flex h-full flex-col rounded-xl border border-line bg-surface p-5">
      <div className="mb-3 flex items-center gap-2">
        <Icon name="trending" size={16} className="text-accent" />
        <h2 className="text-sm font-medium text-muted">Assuntos em alta</h2>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-1" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3 py-1 text-xs transition-colors ${
              tab === t.id ? "bg-accent-soft font-medium" : "text-muted hover:bg-hover"
            }`}
          >
            {t.label}
          </button>
        ))}
        {adding ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addNiche(draft);
            }}
            className="flex items-center gap-1"
          >
            <input
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && (setAdding(false), setDraft(""))}
              placeholder="Ex.: tecnologia"
              maxLength={80}
              className="input h-7 w-40 text-xs"
            />
            <button type="submit" className="btn-ghost text-xs text-accent" disabled={!draft.trim()}>
              Adicionar
            </button>
          </form>
        ) : (
          <button
            onClick={() => setAdding(true)}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted transition-colors hover:bg-hover"
            aria-label="Adicionar nicho"
          >
            <Icon name="plus" size={12} />
            Nicho
          </button>
        )}
      </div>

      {adding && (
        <div className="mb-3 flex flex-wrap gap-1">
          {SUGGESTIONS.filter((s) => !niches.some((n) => n.toLowerCase() === s.toLowerCase())).map((s) => (
            <button key={s} onClick={() => addNiche(s)} className="chip text-xs">
              {s}
            </button>
          ))}
        </div>
      )}

      <div className="max-h-72 min-h-0 flex-1 overflow-y-auto pr-1">
        {error[tab] ? (
          <p className="text-sm text-muted">{error[tab]}</p>
        ) : !list ? (
          <p className="text-sm text-muted">Carregando…</p>
        ) : list.length === 0 ? (
          <p className="text-sm text-muted">Nada por aqui agora.</p>
        ) : (
          <ul className="flex flex-col">
            {list.map((it) => (
              <li key={it.id}>
                <a
                  href={it.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-lg px-2 py-2 transition-colors hover:bg-hover"
                >
                  <span className="line-clamp-2 text-sm">{it.title}</span>
                  {(it.source || it.meta) && (
                    <span className="mt-0.5 block truncate text-xs text-muted">
                      {[it.source, it.meta].filter(Boolean).join(" · ")}
                    </span>
                  )}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>

      {isNiche && (
        <button
          onClick={() => removeNiche(tab.slice(2))}
          className="mt-2 self-start text-xs text-muted transition-colors hover:text-danger"
        >
          Remover nicho “{tab.slice(2)}”
        </button>
      )}
    </div>
  );
}
