"use client";
import type { Asset } from "@studioflow/core";
import { FileText, Folder, Pencil, Trash2, Type, Upload, Video } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/field";
import { beginDrag } from "../canvas/dnd";
import { useEditor } from "../store";

const ACCEPT = ".png,.jpg,.jpeg,.webp,.gif,.svg,.avif,.woff,.woff2,.ttf,.otf,.mp4,.webm,.pdf,.glb";

function formatSize(b: number) {
  return b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} Mo` : `${Math.max(1, Math.round(b / 1024))} Ko`;
}

function isReferenced(asset: Asset): boolean {
  const project = useEditor.getState().project;
  const url = `/assets/${asset.fileName}`;
  return !!project?.pages.some((p) => p.seo.ogImage === url || Object.values(p.nodes).some((n) => n.props.src === url || n.props.poster === url));
}

export function AssetsPanel() {
  const project = useEditor((s) => s.project);
  const input = useRef<HTMLInputElement>(null);
  const [folder, setFolder] = useState("");
  const [busy, setBusy] = useState(false);
  if (!project) return null;
  const assets = project.assets;
  const folders = [...new Set(assets.map((a) => a.folder).filter(Boolean))].sort();

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    for (const file of Array.from(files)) {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", folder);
      const res = await fetch(`/api/projects/${project.id}/assets`, { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        useEditor.getState().notify(`${file.name}: ${data.error ?? "échec de l'envoi"}`, "error");
        continue;
      }
      useEditor.getState().commit("Upload asset", (p) => { p.assets.push(data as Asset); });
    }
    setBusy(false);
    if (input.current) input.current.value = "";
  };

  const remove = async (a: Asset) => {
    if (isReferenced(a) && !window.confirm(`« ${a.name} » est utilisé dans vos pages. Le supprimer quand même ? Les références seront cassées.`)) return;
    await fetch(`/api/projects/${project.id}/assets/${a.fileName}`, { method: "DELETE" });
    useEditor.getState().commit("Delete asset", (p) => { p.assets = p.assets.filter((x) => x.id !== a.id); });
  };

  const rename = (a: Asset) => {
    const name = window.prompt("Nom du fichier (son chemin ne change pas : les références restent valides)", a.name)?.trim();
    if (name) useEditor.getState().commit("Rename asset", (p) => { const x = p.assets.find((y) => y.id === a.id); if (x) x.name = name.slice(0, 120); });
  };
  const move = (a: Asset) => {
    const f = window.prompt("Dossier", a.folder)?.replace(/[^\w -]/g, "").trim();
    if (f !== undefined) useEditor.getState().commit("Move asset", (p) => { const x = p.assets.find((y) => y.id === a.id); if (x) x.folder = f.slice(0, 120); });
  };

  const groups = ["", ...folders].map((f) => ({ folder: f, items: assets.filter((a) => a.folder === f) })).filter((g) => g.items.length);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-1.5 border-b border-line p-2">
        <input ref={input} type="file" multiple accept={ACCEPT} hidden onChange={(e) => upload(e.target.files)} data-testid="asset-input" />
        <Button variant="subtle" onClick={() => input.current?.click()} disabled={busy}>
          <Upload className="size-3.5" /> {busy ? "Envoi…" : "Importer des fichiers"}
        </Button>
        <TextInput value={folder} onChange={(e) => setFolder(e.target.value.replace(/[^\w -]/g, ""))} placeholder="Dossier de destination (facultatif)" aria-label="Dossier de destination" list="sf-asset-folders" onKeyDown={(e) => e.stopPropagation()} />
        <datalist id="sf-asset-folders">{folders.map((f) => <option key={f} value={f} />)}</datalist>
        <p className="text-2xs text-muted">PNG, JPG, WebP, SVG, AVIF, GIF · WOFF2/TTF/OTF (polices) · MP4/WebM · PDF. Les fichiers sont vérifiés (signature + type).</p>
      </div>
      <div className="flex-1 overflow-auto p-2">
        {assets.length === 0 && <p className="p-4 text-center text-2xs text-muted">Aucun fichier. Les images importées peuvent être glissées sur le canvas.</p>}
        {groups.map((g) => (
          <div key={g.folder || "root"} className="mb-3">
            {g.folder && <p className="mb-1 flex items-center gap-1 text-2xs font-semibold text-muted"><Folder className="size-3" />{g.folder}</p>}
            <div className="grid grid-cols-2 gap-1.5">
              {g.items.map((a) => (
                <div key={a.id} className="group relative overflow-hidden rounded-md border border-line bg-panel-2"
                  onPointerDown={(e) => (a.kind === "image" || a.kind === "video") && beginDrag(e, { kind: "asset", assetId: a.id, label: a.name })}>
                  <div className="flex aspect-[4/3] items-center justify-center bg-[repeating-conic-gradient(#eef0f4_0_25%,#ffffff_0_50%)] bg-[length:12px_12px]">
                    {a.kind === "image" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/api/projects/${project.id}/assets/${a.fileName}`} alt={a.name} className="max-h-full max-w-full object-contain" draggable={false} />
                    ) : a.kind === "font" ? <Type className="size-6 text-muted" /> : a.kind === "video" ? <Video className="size-6 text-muted" /> : <FileText className="size-6 text-muted" />}
                  </div>
                  <div className="px-1.5 py-1">
                    <p className="truncate text-2xs text-fg" title={a.name}>{a.name}</p>
                    <p className="text-[10px] text-muted">{a.fileName.split(".").pop()?.toUpperCase()} · {formatSize(a.size)}</p>
                  </div>
                  <div className="absolute right-1 top-1 hidden gap-0.5 group-hover:flex" onPointerDown={(e) => e.stopPropagation()}>
                    <button type="button" aria-label="Renommer" onClick={() => rename(a)} className="rounded bg-black/70 p-1 text-white hover:bg-black"><Pencil className="size-3" /></button>
                    <button type="button" aria-label="Déplacer dans un dossier" onClick={() => move(a)} className="rounded bg-black/70 p-1 text-white hover:bg-black"><Folder className="size-3" /></button>
                    <button type="button" aria-label="Supprimer" onClick={() => remove(a)} className="rounded bg-black/70 p-1 text-white hover:bg-danger"><Trash2 className="size-3" /></button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
