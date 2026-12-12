"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "@/components/Icon";

export type Folder = { id: string; name: string; parent_id: string | null };
export type EntryKind = "note" | "drawing";
export type EntryMeta = {
  id: string;
  title: string;
  kind: EntryKind;
  folder_id: string | null;
  entry_date: string;
  updated_at: string;
};

type Drag = { type: "entry" | "folder"; id: string } | null;

type Props = {
  folders: Folder[];
  entries: EntryMeta[];
  selectedId: string | null;
  activeFolderId: string | null;
  /** busca ativa → lista plana com o caminho da pasta */
  flat: boolean;
  onSelect: (entry: EntryMeta) => void;
  onActivateFolder: (id: string | null) => void;
  onCreate: (kind: EntryKind, folderId: string | null) => void;
  onCreateFolder: (parentId: string | null) => Promise<string | null>;
  onRenameFolder: (id: string, name: string) => void;
  onDeleteFolder: (id: string) => void;
  onMoveEntry: (id: string, folderId: string | null) => void;
  onMoveFolder: (id: string, parentId: string | null) => void;
};

const OPEN_KEY = "diary-open-folders";

function readOpen(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(OPEN_KEY) || "[]"));
  } catch {
    return new Set();
  }
}

export function entryLabel(e: Pick<EntryMeta, "title" | "kind">) {
  return e.title || (e.kind === "drawing" ? "Desenho sem título" : "Sem título");
}

export default function FileTree(props: Props) {
  const { folders, entries, selectedId, activeFolderId, flat } = props;
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | "root" | null>(null);
  const drag = useRef<Drag>(null);

  useEffect(() => setOpen(readOpen()), []);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [menu]);

  function setOpenPersist(next: Set<string>) {
    setOpen(next);
    try {
      localStorage.setItem(OPEN_KEY, JSON.stringify([...next]));
    } catch {}
  }
  function toggle(id: string) {
    const next = new Set(open);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setOpenPersist(next);
  }
  function ensureOpen(id: string | null) {
    if (!id || open.has(id)) return;
    setOpenPersist(new Set(open).add(id));
  }

  const byParent = useMemo(() => {
    const m = new Map<string | null, Folder[]>();
    for (const f of folders) {
      const list = m.get(f.parent_id) ?? [];
      list.push(f);
      m.set(f.parent_id, list);
    }
    m.forEach((l) => l.sort((a, b) => a.name.localeCompare(b.name, "pt-BR")));
    return m;
  }, [folders]);

  const entriesByFolder = useMemo(() => {
    const m = new Map<string | null, EntryMeta[]>();
    for (const e of entries) {
      const list = m.get(e.folder_id) ?? [];
      list.push(e);
      m.set(e.folder_id, list);
    }
    return m;
  }, [entries]);

  const folderById = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);

  function path(folderId: string | null) {
    const parts: string[] = [];
    let cur = folderId ? folderById.get(folderId) : undefined;
    while (cur) {
      parts.unshift(cur.name);
      cur = cur.parent_id ? folderById.get(cur.parent_id) : undefined;
    }
    return parts.join(" / ");
  }

  /** true se `target` é `id` ou está dentro dele (não pode mover pasta para dentro de si). */
  function isInside(target: string | null, id: string) {
    let cur = target;
    while (cur) {
      if (cur === id) return true;
      cur = folderById.get(cur)?.parent_id ?? null;
    }
    return false;
  }

  function canDrop(target: string | null, d: Drag = drag.current) {
    if (!d) return false;
    if (d.type === "folder") return !isInside(target, d.id) && folderById.get(d.id)?.parent_id !== target;
    return entries.find((e) => e.id === d.id)?.folder_id !== target;
  }

  function dropProps(target: string | null) {
    const key = target ?? "root";
    return {
      onDragOver: (ev: React.DragEvent) => {
        if (!canDrop(target)) return;
        ev.preventDefault();
        ev.stopPropagation();
        ev.dataTransfer.dropEffect = "move";
        if (dropTarget !== key) setDropTarget(key);
      },
      onDragLeave: (ev: React.DragEvent) => {
        if (ev.currentTarget.contains(ev.relatedTarget as Node)) return;
        if (dropTarget === key) setDropTarget(null);
      },
      onDrop: (ev: React.DragEvent) => {
        ev.preventDefault();
        ev.stopPropagation();
        const d = drag.current;
        drag.current = null;
        setDropTarget(null);
        if (!d || !canDrop(target, d)) return;
        if (d.type === "entry") props.onMoveEntry(d.id, target);
        else props.onMoveFolder(d.id, target);
        ensureOpen(target);
      },
    };
  }
  function dragProps(d: NonNullable<Drag>) {
    return {
      draggable: true,
      onDragStart: (ev: React.DragEvent) => {
        drag.current = d;
        ev.dataTransfer.effectAllowed = "move";
        ev.dataTransfer.setData("text/plain", d.id);
      },
      onDragEnd: () => {
        drag.current = null;
        setDropTarget(null);
      },
    };
  }

  async function newFolder(parentId: string | null) {
    const id = await props.onCreateFolder(parentId);
    ensureOpen(parentId);
    if (id) setEditing(id);
  }

  function create(kind: EntryKind, folderId: string | null) {
    ensureOpen(folderId);
    props.onCreate(kind, folderId);
  }

  function renderEntry(e: EntryMeta, showPath = false) {
    return (
      <li key={e.id}>
        <button
          {...dragProps({ type: "entry", id: e.id })}
          onClick={() => props.onSelect(e)}
          className={`flex w-full items-center gap-1.5 rounded-lg px-2 py-1 text-left text-sm transition-colors ${
            e.id === selectedId ? "bg-accent-soft text-fg" : "text-fg/85 hover:bg-hover"
          }`}
          title={entryLabel(e)}
        >
          <Icon name={e.kind === "drawing" ? "pencil" : "note"} className="text-muted" />
          <span className="min-w-0 flex-1">
            <span className="block truncate">{entryLabel(e)}</span>
            {showPath && e.folder_id && (
              <span className="block truncate text-xs text-muted">{path(e.folder_id)}</span>
            )}
          </span>
        </button>
      </li>
    );
  }

  function renderFolder(f: Folder) {
    const isOpen = open.has(f.id);
    const children = byParent.get(f.id) ?? [];
    const files = entriesByFolder.get(f.id) ?? [];
    const isDrop = dropTarget === f.id;
    return (
      <li key={f.id} {...dropProps(f.id)}>
        <div
          className={`group relative flex items-center rounded-lg transition-colors ${
            isDrop ? "bg-accent-soft ring-1 ring-accent" : activeFolderId === f.id ? "bg-hover/60" : "hover:bg-hover"
          }`}
        >
          {editing === f.id ? (
            <div className="flex flex-1 items-center gap-1 px-2 py-1">
              <Chevron open={isOpen} />
              <input
                autoFocus
                defaultValue={f.name}
                onFocus={(ev) => ev.target.select()}
                onBlur={(ev) => {
                  const name = ev.target.value.trim();
                  if (name && name !== f.name) props.onRenameFolder(f.id, name);
                  setEditing(null);
                }}
                onKeyDown={(ev) => {
                  if (ev.key === "Enter") (ev.target as HTMLInputElement).blur();
                  if (ev.key === "Escape") setEditing(null);
                }}
                className="min-w-0 flex-1 rounded border border-accent bg-bg px-1 text-sm outline-none"
              />
            </div>
          ) : (
            <button
              {...dragProps({ type: "folder", id: f.id })}
              onClick={() => {
                toggle(f.id);
                props.onActivateFolder(f.id);
              }}
              onDoubleClick={() => setEditing(f.id)}
              className="flex min-w-0 flex-1 items-center gap-1 px-2 py-1 text-left text-sm font-medium"
            >
              <Chevron open={isOpen} />
              <span className="truncate">{f.name || "Sem nome"}</span>
            </button>
          )}
          <button
            onClick={(ev) => {
              ev.stopPropagation();
              setMenu(menu === f.id ? null : f.id);
            }}
            className={`mr-1 rounded px-1.5 text-muted hover:bg-hover hover:text-fg ${
              menu === f.id ? "visible" : "invisible group-hover:visible"
            } max-md:visible`}
            title="Opções da pasta"
          >
            ⋯
          </button>
          {menu === f.id && (
            <div
              onClick={(ev) => ev.stopPropagation()}
              className="absolute right-0 top-full z-30 mt-1 w-48 rounded-lg border border-line bg-bg py-1 text-sm shadow-lg"
            >
              <MenuItem onClick={() => (setMenu(null), create("note", f.id))}><Icon name="note" className="mr-2 inline" />Nova nota aqui</MenuItem>
              <MenuItem onClick={() => (setMenu(null), create("drawing", f.id))}><Icon name="pencil" className="mr-2 inline" />Novo desenho aqui</MenuItem>
              <MenuItem onClick={() => (setMenu(null), newFolder(f.id))}><Icon name="folder" className="mr-2 inline" />Nova subpasta</MenuItem>
              <MenuItem onClick={() => (setMenu(null), setEditing(f.id))}>Renomear</MenuItem>
              <MenuItem onClick={() => (setMenu(null), props.onDeleteFolder(f.id))} danger>
                Apagar pasta
              </MenuItem>
            </div>
          )}
        </div>
        {isOpen && (children.length > 0 || files.length > 0) && (
          <ul className="ml-[15px] border-l border-line pl-1.5">
            {children.map(renderFolder)}
            {files.map((e) => renderEntry(e))}
          </ul>
        )}
      </li>
    );
  }

  const rootFolders = byParent.get(null) ?? [];
  const rootFiles = entriesByFolder.get(null) ?? [];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-0.5 px-3 pb-2 text-muted">
        <IconBtn title="Nova nota" onClick={() => create("note", activeFolderId)}>
          <Icon name="note" />
        </IconBtn>
        <IconBtn title="Novo desenho" onClick={() => create("drawing", activeFolderId)}>
          <Icon name="pencil" />
        </IconBtn>
        <IconBtn title="Nova pasta" onClick={() => newFolder(activeFolderId)}>
          <Icon name="folder" />
        </IconBtn>
        <IconBtn title="Recolher todas as pastas" onClick={() => setOpenPersist(new Set())}>
          <Icon name="collapse" />
        </IconBtn>
        {activeFolderId && (
          <button
            onClick={() => props.onActivateFolder(null)}
            className="ml-auto truncate rounded px-1.5 text-xs hover:bg-hover hover:text-fg"
            title="Novos itens vão para esta pasta — clique para voltar à raiz"
          >
            em {folderById.get(activeFolderId)?.name ?? "…"}
          </button>
        )}
      </div>

      {flat ? (
        <ul className="flex-1 overflow-y-auto px-2 pb-3">{entries.map((e) => renderEntry(e, true))}</ul>
      ) : (
        <ul
          {...dropProps(null)}
          onClick={(ev) => {
            if (ev.target === ev.currentTarget) props.onActivateFolder(null);
          }}
          className={`flex-1 overflow-y-auto px-2 pb-3 ${dropTarget === "root" ? "bg-accent-soft/40" : ""}`}
        >
          {rootFolders.map(renderFolder)}
          {rootFiles.map((e) => renderEntry(e))}
        </ul>
      )}
    </div>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      className={`shrink-0 text-muted transition-transform ${open ? "rotate-90" : ""}`}
      aria-hidden
    >
      <path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconBtn({ children, title, onClick }: { children: React.ReactNode; title: string; onClick: () => void }) {
  return (
    <button onClick={onClick} title={title} aria-label={title} className="rounded-lg px-2 py-1 text-sm hover:bg-hover hover:text-fg">
      {children}
    </button>
  );
}

function MenuItem({ children, onClick, danger }: { children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`block w-full px-3 py-1.5 text-left hover:bg-hover ${danger ? "text-danger" : ""}`}
    >
      {children}
    </button>
  );
}
