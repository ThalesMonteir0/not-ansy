"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  const dialogRef = useRef<HTMLDialogElement>(null);

  function openModal() {
    setLabel("");
    setUrl("");
    dialogRef.current?.showModal();
  }

  function closeModal() {
    dialogRef.current?.close();
  }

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
      closeModal();
    }
  }

  async function removeLink(id: string) {
    setLinks((prev) => prev.filter((l) => l.id !== id));
    await supabase.from("dashboard_links").delete().eq("id", id);
  }

  return (
    <div className="rounded-xl border border-line bg-surface p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-muted">Links de interesse</h2>
        <button
          type="button"
          onClick={openModal}
          className="btn-ghost text-sm text-accent"
          aria-label="Adicionar link"
        >
          + Adicionar
        </button>
      </div>
      {loading ? (
        <p className="text-sm text-muted">Carregando…</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {links.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 hover:bg-hover">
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
      <dialog
        ref={dialogRef}
        onClick={(e) => e.target === e.currentTarget && closeModal()}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-line bg-surface p-5 text-fg backdrop:bg-black/50"
      >
        <form onSubmit={addLink} className="flex flex-col gap-3">
          <h3 className="text-sm font-medium">Novo link</h3>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Nome"
            className="input text-sm"
            autoFocus
          />
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="URL"
            className="input text-sm"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={closeModal} className="btn-ghost text-sm">
              Cancelar
            </button>
            <button type="submit" className="btn-primary text-sm">
              Adicionar
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
