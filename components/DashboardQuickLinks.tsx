"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type LinkRow = {
  id: string;
  label: string;
  url: string;
  position: number;
};

function normalizeUrl(url: string) {
  const trimmed = url.trim();
  if (!trimmed) return trimmed;
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export default function DashboardQuickLinks() {
  const supabase = useMemo(() => createClient(), []);
  const [links, setLinks] = useState<LinkRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("dashboard_links")
        .select("id, label, url, position")
        .order("position", { ascending: true });
      setLinks(data ?? []);
      setLoading(false);
    })();
  }, [supabase]);

  async function addLink(e: React.FormEvent) {
    e.preventDefault();
    if (!label.trim() || !url.trim()) return;
    const position = links.length ? Math.max(...links.map((l) => l.position)) + 1 : 0;
    const { data, error } = await supabase
      .from("dashboard_links")
      .insert({ label: label.trim(), url: normalizeUrl(url), position })
      .select()
      .single();
    if (!error && data) {
      setLinks((prev) => [...prev, data]);
      setLabel("");
      setUrl("");
    }
  }

  async function removeLink(id: string) {
    setLinks((prev) => prev.filter((l) => l.id !== id));
    await supabase.from("dashboard_links").delete().eq("id", id);
  }

  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <h2 className="mb-3 text-sm font-medium text-muted">Links de interesse</h2>
      {loading ? (
        <p className="text-sm text-muted">Carregando…</p>
      ) : (
        <ul className="mb-3 flex flex-col gap-1">
          {links.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-2 rounded-md px-2 py-1 hover:bg-hover">
              <a href={l.url} target="_blank" rel="noopener noreferrer" className="truncate text-sm text-accent">
                {l.label}
              </a>
              <button
                onClick={() => removeLink(l.id)}
                className="shrink-0 text-xs text-muted hover:text-fg"
                title="Remover"
              >
                remover
              </button>
            </li>
          ))}
          {links.length === 0 && <li className="text-sm text-muted">Nenhum link ainda.</li>}
        </ul>
      )}
      <form onSubmit={addLink} className="flex flex-col gap-2 sm:flex-row">
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Nome"
          className="input flex-1 text-sm"
        />
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="URL"
          className="input flex-1 text-sm"
        />
        <button type="submit" className="btn-primary text-sm">
          Adicionar
        </button>
      </form>
    </div>
  );
}
