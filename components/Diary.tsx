"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Icon from "@/components/Icon";
import dynamic from "next/dynamic";
import JSZip from "jszip";
import { createClient } from "@/lib/supabase/client";
import { useDarkMode } from "@/lib/useDarkMode";
import MarkdownPreview from "./MarkdownPreview";
import FileTree, { entryLabel, type EntryKind, type EntryMeta, type Folder } from "./FileTree";
import type { DrawingScene } from "./DrawingEditor";

const MarkdownEditor = dynamic(() => import("./MarkdownEditor"), { ssr: false });
const DrawingEditor = dynamic(() => import("./DrawingEditor"), {
  ssr: false,
  loading: () => <div className="p-6 text-sm text-muted">Carregando quadro…</div>,
});

type Entry = EntryMeta & {
  content: string;
  drawing: DrawingScene | null;
};

type SaveState = "saved" | "dirty" | "saving" | "error";

const META = "id,title,kind,folder_id,entry_date,updated_at";
const FULL = `${META},content,drawing`;

function slug(s: string) {
  return (
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\w\s.-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .toLowerCase() || "sem-titulo"
  );
}

function drawingTitle() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `Drawing ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}`;
}

/** ids da pasta e de todas as subpastas */
function descendants(folders: Folder[], id: string) {
  const out = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of folders) {
      if (f.parent_id && out.has(f.parent_id) && !out.has(f.id)) {
        out.add(f.id);
        grew = true;
      }
    }
  }
  return out;
}

export default function Diary() {
  const supabase = useMemo(() => createClient(), []);
  const dark = useDarkMode();
  const [entries, setEntries] = useState<EntryMeta[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Entry | null>(null);
  const [mode, setMode] = useState<"edit" | "preview">("preview");
  const [save, setSave] = useState<SaveState>("saved");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectSeq = useRef(0);

  const load = useCallback(
    async (q = "") => {
      let query = supabase
        .from("entries")
        .select(META)
        .order("entry_date", { ascending: false })
        .order("updated_at", { ascending: false });
      // remove caracteres que quebram a sintaxe do filtro do PostgREST
      const term = q.replace(/[,()%*\\]/g, " ").trim();
      if (term) {
        query = query.or(`title.ilike.%${term}%,content.ilike.%${term}%`);
      }
      const [{ data }, { data: fs }] = await Promise.all([
        query,
        supabase.from("folders").select("id,name,parent_id"),
      ]);
      setEntries((data as EntryMeta[]) ?? []);
      setFolders(fs ?? []);
      setLoading(false);
      return (data as EntryMeta[]) ?? [];
    },
    [supabase],
  );

  const open = useCallback(
    async (id: string) => {
      const seq = ++selectSeq.current;
      setSelectedId(id);
      const { data } = await supabase.from("entries").select(FULL).eq("id", id).single();
      // ignora respostas de cliques antigos
      if (seq !== selectSeq.current || !data) return;
      setDraft(data as Entry);
      setMode("preview"); // notas existentes abrem para leitura; "Editar" muda para o editor
    },
    [supabase],
  );

  useEffect(() => {
    load().then((data) => {
      if (data.length) open(data[0].id);
    });
  }, [load, open]);

  useEffect(() => {
    const t = setTimeout(() => load(search), 250);
    return () => clearTimeout(t);
  }, [search, load]);

  const persist = useCallback(
    async (entry: Entry) => {
      setSave("saving");
      const patch =
        entry.kind === "drawing"
          ? { title: entry.title, entry_date: entry.entry_date, drawing: entry.drawing }
          : { title: entry.title, content: entry.content, entry_date: entry.entry_date };
      const { error } = await supabase.from("entries").update(patch).eq("id", entry.id);
      setSave(error ? "error" : "saved");
      if (!error) {
        setEntries((list) =>
          list.map((e) =>
            e.id === entry.id ? { ...e, title: entry.title, entry_date: entry.entry_date } : e,
          ),
        );
      }
    },
    [supabase],
  );

  function updateDraft(patch: Partial<Entry>) {
    if (!draft) return;
    const next = { ...draft, ...patch };
    setDraft(next);
    setSave("dirty");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => persist(next), 1000);
  }

  async function flush() {
    if (saveTimer.current && draft && save === "dirty") {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
      await persist(draft);
    }
  }

  async function select(entry: EntryMeta) {
    await flush();
    setActiveFolderId(entry.folder_id);
    setSidebarOpen(false);
    if (entry.id !== selectedId) await open(entry.id);
  }

  async function createEntry(kind: EntryKind, folderId: string | null) {
    await flush();
    const { data, error } = await supabase
      .from("entries")
      .insert({
        title: kind === "drawing" ? drawingTitle() : "",
        content: "",
        kind,
        folder_id: folderId,
        drawing: kind === "drawing" ? { elements: [], appState: {}, files: {} } : null,
      })
      .select(FULL)
      .single();
    if (error || !data) {
      alert("Falha ao criar: " + (error?.message ?? "erro desconhecido"));
      return;
    }
    const entry = data as Entry;
    setEntries((list) => [entry, ...list]);
    selectSeq.current++;
    setSelectedId(entry.id);
    setDraft(entry);
    setActiveFolderId(folderId);
    setMode("edit");
    setSidebarOpen(false);
  }

  async function deleteEntry() {
    if (!draft || !confirm(`Apagar "${entryLabel(draft)}"? Não dá para desfazer.`)) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    await supabase.from("entries").delete().eq("id", draft.id);
    const rest = entries.filter((e) => e.id !== draft.id);
    setEntries(rest);
    setDraft(null);
    setSelectedId(null);
    setSave("saved");
    if (rest[0]) open(rest[0].id);
  }

  async function createFolder(parentId: string | null) {
    const { data, error } = await supabase
      .from("folders")
      .insert({ name: "Nova pasta", parent_id: parentId })
      .select("id,name,parent_id")
      .single();
    if (error || !data) {
      alert("Falha ao criar pasta: " + (error?.message ?? "erro desconhecido"));
      return null;
    }
    setFolders((list) => [...list, data]);
    setActiveFolderId(data.id);
    return data.id as string;
  }

  async function renameFolder(id: string, name: string) {
    setFolders((list) => list.map((f) => (f.id === id ? { ...f, name } : f)));
    await supabase.from("folders").update({ name }).eq("id", id);
  }

  async function deleteFolder(id: string) {
    const ids = descendants(folders, id);
    const nFiles = entries.filter((e) => e.folder_id && ids.has(e.folder_id)).length;
    const name = folders.find((f) => f.id === id)?.name ?? "";
    const msg =
      nFiles || ids.size > 1
        ? `Apagar a pasta "${name}" com ${nFiles} arquivo(s) e ${ids.size - 1} subpasta(s)? Não dá para desfazer.`
        : `Apagar a pasta "${name}"?`;
    if (!confirm(msg)) return;
    const { error } = await supabase.from("folders").delete().eq("id", id);
    if (error) {
      alert("Falha ao apagar pasta: " + error.message);
      return;
    }
    setFolders((list) => list.filter((f) => !ids.has(f.id)));
    setEntries((list) => list.filter((e) => !(e.folder_id && ids.has(e.folder_id))));
    if (activeFolderId && ids.has(activeFolderId)) setActiveFolderId(null);
    if (draft?.folder_id && ids.has(draft.folder_id)) {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      setSave("saved");
      setDraft(null);
      setSelectedId(null);
    }
  }

  async function moveEntry(id: string, folderId: string | null) {
    setEntries((list) => list.map((e) => (e.id === id ? { ...e, folder_id: folderId } : e)));
    setDraft((d) => (d && d.id === id ? { ...d, folder_id: folderId } : d));
    await supabase.from("entries").update({ folder_id: folderId }).eq("id", id);
  }

  async function moveFolder(id: string, parentId: string | null) {
    setFolders((list) => list.map((f) => (f.id === id ? { ...f, parent_id: parentId } : f)));
    await supabase.from("folders").update({ parent_id: parentId }).eq("id", id);
  }

  const uploadImage = useCallback(
    async (file: File) => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return null;
      const ext = file.name.split(".").pop() || "png";
      const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("diary-images").upload(path, file);
      if (error) {
        alert("Falha ao enviar imagem: " + error.message);
        return null;
      }
      return supabase.storage.from("diary-images").getPublicUrl(path).data.publicUrl;
    },
    [supabase],
  );

  async function exportZip() {
    await flush();
    const [{ data }, { data: fs }] = await Promise.all([
      supabase.from("entries").select("title,content,entry_date,kind,folder_id,drawing").order("entry_date"),
      supabase.from("folders").select("id,name,parent_id"),
    ]);
    const byId = new Map((fs ?? []).map((f) => [f.id, f]));
    const dirOf = (folderId: string | null) => {
      const parts: string[] = [];
      let cur = folderId ? byId.get(folderId) : undefined;
      while (cur) {
        parts.unshift(slug(cur.name));
        cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
      }
      return parts.length ? parts.join("/") + "/" : "";
    };
    const zip = new JSZip();
    const used = new Set<string>();
    (data ?? []).forEach((e) => {
      const ext = e.kind === "drawing" ? ".excalidraw" : ".md";
      const dir = dirOf(e.folder_id);
      const base = e.kind === "drawing" ? slug(e.title) : `${e.entry_date} ${slug(e.title)}`;
      let name = dir + base;
      let n = 2;
      while (used.has(name + ext)) name = `${dir}${base}-${n++}`;
      used.add(name + ext);
      if (e.kind === "drawing") {
        const scene = (e.drawing ?? {}) as DrawingScene;
        const file = {
          type: "excalidraw",
          version: 2,
          source: "not-ansy",
          elements: scene.elements ?? [],
          appState: scene.appState ?? {},
          files: scene.files ?? {},
        };
        zip.file(name + ext, JSON.stringify(file, null, 2));
      } else {
        const body = `---\ndate: ${e.entry_date}\ntitle: "${(e.title || "").replace(/"/g, '\\"')}"\n---\n\n${e.content}`;
        zip.file(name + ext, body);
      }
    });
    // pastas vazias também vão para o zip
    (fs ?? []).forEach((f) => zip.folder(dirOf(f.id).replace(/\/$/, "")));
    const blob = await zip.generateAsync({ type: "blob" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `diario-${new Date().toISOString().slice(0, 10)}.zip`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const isDrawing = draft?.kind === "drawing";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "e" && !isDrawing) {
        e.preventDefault();
        setMode((m) => (m === "edit" ? "preview" : "edit"));
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        flush();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const saveLabel = { saved: "Salvo", dirty: "Editando…", saving: "Salvando…", error: "Erro ao salvar" }[save];

  const toolbar = draft && (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <button onClick={() => setSidebarOpen(true)} className="btn-ghost md:hidden">
        <Icon name="menu" />Arquivos
      </button>
      <input
        type="date"
        value={draft.entry_date}
        onChange={(e) => updateDraft({ entry_date: e.target.value })}
        className="rounded-lg border border-line bg-transparent px-2 py-1 text-muted"
      />
      <span className={`text-xs ${save === "error" ? "text-danger" : "text-muted"}`}>{saveLabel}</span>
      <div className="ml-auto flex gap-1">
        {!isDrawing && (
          <button
            onClick={() => setMode(mode === "edit" ? "preview" : "edit")}
            className="btn-ghost"
            title="Ctrl/⌘ + E"
          >
            {mode === "edit" ? <><Icon name="eye" />Visualizar</> : <><Icon name="pencil" />Editar</>}
          </button>
        )}
        <button onClick={deleteEntry} className="btn-ghost text-danger">
          Apagar
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-[calc(100vh-var(--topbar))]">
      {/* Sidebar */}
      <aside
        className={`${sidebarOpen ? "flex" : "hidden"} fixed inset-0 top-[var(--topbar)] z-20 w-full flex-col border-r border-line bg-surface md:sticky md:top-[var(--topbar)] md:flex md:h-[calc(100vh-var(--topbar))] md:w-72 md:shrink-0`}
      >
        <div className="flex gap-2 p-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar…"
            className="input flex-1"
          />
          <button onClick={() => setSidebarOpen(false)} className="btn-ghost md:hidden" aria-label="Fechar">
            <Icon name="x" />
          </button>
        </div>
        {loading ? (
          <p className="px-5 py-2 text-sm text-muted">Carregando…</p>
        ) : (
          <>
            {entries.length === 0 && folders.length === 0 && (
              <p className="px-5 pb-2 text-sm text-muted">
                {search ? "Nada encontrado." : "Nenhuma entrada ainda."}
              </p>
            )}
            <FileTree
              folders={folders}
              entries={entries}
              selectedId={selectedId}
              activeFolderId={activeFolderId}
              flat={search.trim() !== ""}
              onSelect={select}
              onActivateFolder={setActiveFolderId}
              onCreate={createEntry}
              onCreateFolder={createFolder}
              onRenameFolder={renameFolder}
              onDeleteFolder={deleteFolder}
              onMoveEntry={moveEntry}
              onMoveFolder={moveFolder}
            />
          </>
        )}
        <button onClick={exportZip} className="m-3 text-sm text-muted hover:text-fg">
          ⬇ Exportar tudo (.zip)
        </button>
      </aside>

      {/* Editor */}
      {draft && isDrawing ? (
        <section className="flex h-[calc(100vh-var(--topbar))] min-w-0 flex-1 flex-col">
          <div className="flex flex-col gap-2 border-b border-line px-4 py-3">
            {toolbar}
            <input
              value={draft.title}
              onChange={(e) => updateDraft({ title: e.target.value })}
              placeholder="Nome do desenho"
              className="w-full bg-transparent text-xl font-medium outline-none placeholder:text-muted"
            />
          </div>
          <div className="min-h-0 flex-1">
            <DrawingEditor
              key={draft.id}
              value={draft.drawing}
              onChange={(drawing) => updateDraft({ drawing })}
              dark={dark}
            />
          </div>
        </section>
      ) : (
        <section className="min-w-0 flex-1 px-4 py-6 md:px-12">
          <div className="mx-auto max-w-3xl">
            <div className="mb-4">
              {toolbar ?? (
                <button onClick={() => setSidebarOpen(true)} className="btn-ghost md:hidden">
                  <Icon name="menu" />Arquivos
                </button>
              )}
            </div>

            {draft ? (
              <>
                <input
                  value={draft.title}
                  onChange={(e) => updateDraft({ title: e.target.value })}
                  readOnly={mode === "preview"}
                  placeholder="Título"
                  className="mb-2 w-full bg-transparent text-3xl font-medium outline-none placeholder:text-muted"
                />
                {mode === "edit" ? (
                  <MarkdownEditor
                    key={draft.id}
                    value={draft.content}
                    onChange={(content) => updateDraft({ content })}
                    onImage={uploadImage}
                    dark={dark}
                  />
                ) : (
                  <div className="py-3">
                    <MarkdownPreview content={draft.content} />
                  </div>
                )}
              </>
            ) : (
              !loading &&
              !selectedId && (
                <div className="py-24 text-center text-muted">
                  <p className="mb-4">
                    {entries.length ? "Escolha um arquivo na barra lateral." : "Seu diário está vazio."}
                  </p>
                  <div className="flex justify-center gap-2">
                    <button onClick={() => createEntry("note", activeFolderId)} className="btn-primary">
                      Nova nota
                    </button>
                    <button
                      onClick={() => createEntry("drawing", activeFolderId)}
                      className="rounded-lg border border-line px-4 py-2 hover:bg-hover"
                    >
                      Novo desenho
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        </section>
      )}
    </div>
  );
}
