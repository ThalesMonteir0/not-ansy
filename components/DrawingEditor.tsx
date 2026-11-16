"use client";

import { useMemo, useRef } from "react";
import { Excalidraw } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";

/** Cena salva no banco (coluna entries.drawing). Mesmo formato do arquivo .excalidraw. */
export type DrawingScene = {
  elements: readonly unknown[];
  appState?: { viewBackgroundColor?: string };
  files?: Record<string, unknown>;
};

type Props = {
  value: DrawingScene | null;
  onChange: (scene: DrawingScene) => void;
  dark?: boolean;
};

type El = { version: number; isDeleted?: boolean };

/** Assinatura barata da cena: muda só quando o desenho muda de fato (não em zoom/seleção). */
function fingerprint(elements: readonly El[], bg: string | undefined, files: object) {
  let v = 0;
  for (const el of elements) v += el.version;
  return `${elements.length}:${v}:${bg ?? ""}:${Object.keys(files).length}`;
}

export default function DrawingEditor({ value, onChange, dark }: Props) {
  const initialData = useMemo(
    () => ({
      elements: (value?.elements ?? []) as never,
      appState: { viewBackgroundColor: value?.appState?.viewBackgroundColor },
      files: (value?.files ?? {}) as never,
      scrollToContent: true,
    }),
    // só na montagem: o componente é remontado (key) ao trocar de entrada
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const last = useRef<string | null>(null);

  return (
    <div className="h-full w-full">
      <Excalidraw
        initialData={initialData}
        theme={dark ? "dark" : "light"}
        langCode="pt-BR"
        onChange={(elements, appState, files) => {
          const fp = fingerprint(elements as readonly El[], appState.viewBackgroundColor, files);
          if (last.current === null) {
            // primeira chamada = cena inicial carregada, não é edição
            last.current = fp;
            return;
          }
          if (fp === last.current) return;
          last.current = fp;
          const live = (elements as readonly El[]).filter((e) => !e.isDeleted);
          // guarda só os arquivos (imagens) ainda usados por algum elemento
          const used = new Set(
            live.map((e) => (e as { fileId?: string }).fileId).filter(Boolean) as string[],
          );
          const keptFiles = Object.fromEntries(Object.entries(files).filter(([id]) => used.has(id)));
          onChange({
            elements: live,
            appState: { viewBackgroundColor: appState.viewBackgroundColor },
            files: keptFiles,
          });
        }}
      />
    </div>
  );
}
