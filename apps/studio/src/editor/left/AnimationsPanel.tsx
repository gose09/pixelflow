"use client";
/**
 * Animations workspace (Webflow-like interactions):
 *  - library of built-in effects + the project's own timelines;
 *  - keyframe timeline editor (opacity, move, scale, rotate, blur) with live preview;
 *  - apply to the selection, play on the canvas.
 * Everything compiles to real CSS (@keyframes + Tailwind animate-[…] classes).
 */
import {
  BUILTIN_ANIMATIONS, CATEGORY_LABELS, KEYFRAME_PROPS, addAnimationDef, duplicateAnimationDef, removeAnimationDef, renameAnimationDef,
  setAnimation, setKeyframes, sortKeyframes, type Animation, type AnimationDef, type Keyframe, type KeyframeProp,
} from "@studioflow/core";
import { ArrowLeft, Copy, Diamond, Pause, Play, Plus, Sparkles, Trash2, Wand2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CommitInput } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { playKeyframes, playPage } from "../animation/play";
import { currentPage, useEditor } from "../store";

const PREVIEW: Animation = { preset: "preview", trigger: "load", duration: 1200, delay: 0, easing: "ease-out" };

const PROP_META: Record<KeyframeProp, { label: string; unit: string; min: number; max: number; step: number; rest: number; scale?: number }> = {
  opacity: { label: "Opacité", unit: "%", min: 0, max: 100, step: 1, rest: 100, scale: 100 },
  x: { label: "Déplacement X", unit: "px", min: -400, max: 400, step: 1, rest: 0 },
  y: { label: "Déplacement Y", unit: "px", min: -400, max: 400, step: 1, rest: 0 },
  scale: { label: "Échelle", unit: "%", min: 0, max: 300, step: 1, rest: 100, scale: 100 },
  rotate: { label: "Rotation", unit: "°", min: -360, max: 360, step: 1, rest: 0 },
  blur: { label: "Flou", unit: "px", min: 0, max: 40, step: 0.5, rest: 0 },
};

/** Apply an effect to the selected elements, keeping their timing when they already have one. */
function applyToSelection(name: string, defaults?: Partial<Animation>) {
  const s = useEditor.getState();
  const page = currentPage(s);
  const ids = s.selection.filter((id) => id !== page?.rootId);
  if (!ids.length) return s.notify("Sélectionnez d'abord un élément sur le canvas", "error");
  s.commit("Appliquer l'animation", (_p, pg) => {
    for (const id of ids) {
      const prev = pg.nodes[id]?.animation;
      const next: Animation = { trigger: "scroll", duration: 600, delay: 0, easing: "ease-out", ...prev, ...defaults, preset: name };
      setAnimation(pg, id, next);
    }
  });
  s.set("rightTab", "interactions");
  s.notify(`Animation appliquée à ${ids.length} élément${ids.length > 1 ? "s" : ""}`, "ok");
}

export function AnimationsPanel() {
  const project = useEditor((s) => s.project);
  const editId = useEditor((s) => s.animationEditId);
  const def = project?.animations.find((a) => a.id === editId);
  if (!project) return null;
  if (def) return <TimelineEditor def={def} />;
  return <Library />;
}

function Swatch({ keyframes, timing }: { keyframes: Keyframe[]; timing?: Partial<Animation> }) {
  const ref = useRef<HTMLSpanElement>(null);
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-panel-3"
      onPointerEnter={() => ref.current && playKeyframes(ref.current, keyframes, { ...PREVIEW, duration: Math.min(timing?.duration ?? 900, 1500), easing: timing?.easing ?? "ease-out", iterations: 1 })}>
      <span ref={ref} className="size-3.5 rounded-[4px] bg-accent" />
    </span>
  );
}

function Library() {
  const project = useEditor((s) => s.project)!;
  const hasSelection = useEditor((s) => s.selection.length > 0 && !s.selection.includes(currentPage(s)?.rootId ?? ""));
  const s = useEditor.getState;
  const create = () => {
    const label = window.prompt("Nom de la nouvelle animation", "Mon animation")?.trim();
    if (!label) return;
    let id = "";
    s().commit("Nouvelle animation", (p) => { id = addAnimationDef(p, label).id; });
    s().set("animationEditId", id);
  };
  const customize = (name: string, label: string, keyframes: Keyframe[]) => {
    let id = "";
    s().commit("Nouvelle animation", (p) => { id = addAnimationDef(p, `${label} perso`, keyframes).id; });
    s().set("animationEditId", id);
    void name;
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="animations-panel">
      <div className="flex flex-col gap-1.5 border-b border-line p-2">
        <Button variant="subtle" onClick={() => {
          const st = s();
          const page = currentPage(st);
          if (st.mode === "code" || st.mode === "preview") st.set("mode", "design");
          setTimeout(() => {
            const n = page ? playPage(st.project!, page) : 0;
            if (!n) st.notify("Aucune animation sur cette page", "info");
          }, 50);
        }}>
          <Play className="size-3.5" /> Lire les animations de la page
        </Button>
        <p className="text-2xs leading-relaxed text-muted">
          {hasSelection ? "Cliquez sur « Appliquer » pour animer la sélection, ou survolez un effet pour le prévisualiser." : "Sélectionnez un élément sur le canvas pour lui appliquer un effet."}
        </p>
      </div>
      <div className="flex-1 overflow-auto p-2">
        <div className="mb-1 flex items-center justify-between px-1">
          <p className="text-2xs font-semibold uppercase tracking-wider text-muted">Mes animations</p>
          <Button size="sm" variant="subtle" onClick={create} data-testid="new-animation"><Plus className="size-3" /> Nouvelle</Button>
        </div>
        {project.animations.length === 0 && (
          <p className="mb-2 rounded-md border border-dashed border-line px-3 py-3 text-2xs text-muted">
            Créez vos propres timelines : plusieurs étapes, déplacement, échelle, rotation, flou, opacité.
          </p>
        )}
        <div className="mb-3 grid gap-0.5">
          {project.animations.map((a) => (
            <AnimRow key={a.id} label={a.label} sub={`sf-${a.name} · ${a.keyframes.length} étapes`} keyframes={a.keyframes}
              onOpen={() => s().set("animationEditId", a.id)}
              onApply={hasSelection ? () => applyToSelection(a.name) : undefined} />
          ))}
        </div>
        {(Object.keys(CATEGORY_LABELS) as (keyof typeof CATEGORY_LABELS)[]).map((cat) => (
          <div key={cat} className="mb-3">
            <p className="px-1 pb-1 text-2xs font-semibold uppercase tracking-wider text-muted">{CATEGORY_LABELS[cat]}</p>
            <div className="grid gap-0.5">
              {BUILTIN_ANIMATIONS.filter((b) => b.category === cat).map((b) => (
                <AnimRow key={b.name} label={b.label} sub={`${b.defaults.duration} ms${b.defaults.iterations === 0 ? " · en boucle" : ""}`} keyframes={b.keyframes} timing={b.defaults}
                  testId={`anim-${b.name}`}
                  onOpen={() => customize(b.name, b.label, b.keyframes)} openLabel="Personnaliser"
                  onApply={hasSelection ? () => applyToSelection(b.name, b.defaults) : undefined} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AnimRow({ label, sub, keyframes, timing, onOpen, onApply, openLabel = "Modifier", testId }: {
  label: string; sub: string; keyframes: Keyframe[]; timing?: Partial<Animation>; onOpen: () => void; onApply?: () => void; openLabel?: string; testId?: string;
}) {
  return (
    <div className="group flex items-center gap-2 rounded-md border border-transparent px-1.5 py-1 hover:border-line hover:bg-panel-2" data-testid={testId}>
      <Swatch keyframes={keyframes} timing={timing} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs text-fg">{label}</p>
        <p className="truncate text-2xs text-muted">{sub}</p>
      </div>
      <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
        <Button size="sm" onClick={onOpen} title={openLabel}><Wand2 className="size-3" /></Button>
        {onApply && <Button size="sm" variant="subtle" onClick={onApply}>Appliquer</Button>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ timeline editor

function TimelineEditor({ def }: { def: AnimationDef }) {
  const s = useEditor.getState;
  const [selected, setSelected] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const anim = useRef<globalThis.Animation | null>(null);
  const hasSelection = useEditor((st) => st.selection.length > 0 && !st.selection.includes(currentPage(st)?.rootId ?? ""));
  // Timing used for the preview: the selected element's when it uses this timeline.
  const timing = useEditor((st) => {
    const pg = currentPage(st);
    const n = st.selection.map((id) => pg?.nodes[id]).find((x) => x?.animation?.preset === def.name);
    return n?.animation;
  });
  const usage = useEditor((st) => st.project?.pages.reduce((acc, p) => acc + Object.values(p.nodes).filter((n) => n.animation?.preset === def.name).length, 0) ?? 0);
  const frames = sortKeyframes(def.keyframes);
  const current = frames[Math.min(selected, frames.length - 1)]!;
  const key = JSON.stringify(frames) + JSON.stringify(timing);

  // Loop the preview; drive the playhead from the animation clock.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const a = playKeyframes(el, frames, { ...(timing ?? PREVIEW), preset: def.name, delay: 0, iterations: 1 });
    if (!a) return;
    anim.current = a;
    a.onfinish = () => { if (playing) { a.currentTime = 0; void a.play(); } };
    if (!playing) a.pause();
    let raf = 0;
    const tick = () => {
      const t = Number(a.currentTime ?? 0);
      const d = Number(a.effect?.getComputedTiming().activeDuration ?? 1) || 1;
      setProgress(Math.max(0, Math.min(1, t / d)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); a.cancel(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, playing]);

  const commit = (next: Keyframe[], coalesce?: string) =>
    s().commit("Timeline", (p) => setKeyframes(p, def.id, next), coalesce ? { coalesce } : undefined);
  const patchCurrent = (patch: Partial<Keyframe>, coalesce?: string) => {
    const next = frames.map((k) => (k === current ? { ...k, ...patch } : k));
    for (const k of next) for (const p of KEYFRAME_PROPS) if (k[p] === undefined) delete k[p];
    commit(next, coalesce);
  };
  const addAt = (offset: number) => {
    const o = Math.round(Math.max(0, Math.min(100, offset)));
    if (frames.some((k) => k.offset === o)) return;
    // Copy the values of the previous step so the new one starts "in place".
    const prev = [...frames].reverse().find((k) => k.offset < o) ?? frames[0]!;
    const next = sortKeyframes([...frames, { ...prev, offset: o }]);
    commit(next);
    setSelected(next.findIndex((k) => k.offset === o));
  };
  const removeCurrent = () => {
    if (frames.length <= 2) return s().notify("Une animation a au moins deux étapes", "error");
    commit(frames.filter((k) => k !== current));
    setSelected(0);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="timeline-editor">
      <div className="flex items-center gap-1 border-b border-line p-2">
        <Button size="icon-sm" aria-label="Retour à la bibliothèque" onClick={() => s().set("animationEditId", null)}><ArrowLeft className="size-3.5" /></Button>
        <CommitInput value={def.label} ariaLabel="Nom de l'animation" className="flex-1 [&_input]:text-xs [&_input]:font-medium"
          onCommit={(v) => v && s().commit("Renommer l'animation", (p) => renameAnimationDef(p, def.id, v))} />
        <Button size="icon-sm" aria-label="Dupliquer l'animation" title="Dupliquer" onClick={() => {
          let id = "";
          s().commit("Dupliquer l'animation", (p) => { id = duplicateAnimationDef(p, def.id).id; });
          s().set("animationEditId", id);
        }}><Copy className="size-3" /></Button>
        <Button size="icon-sm" aria-label="Supprimer l'animation" title="Supprimer" onClick={() => {
          if (usage && !window.confirm(`« ${def.label} » est utilisée par ${usage} élément${usage > 1 ? "s" : ""}. La supprimer quand même ?`)) return;
          s().commit("Supprimer l'animation", (p) => { removeAnimationDef(p, def.id); });
          s().set("animationEditId", null);
        }}><Trash2 className="size-3" /></Button>
      </div>

      <div className="flex-1 overflow-auto">
        {/* live preview */}
        <div className="relative m-2 flex h-36 items-center justify-center overflow-hidden rounded-lg border border-line bg-[radial-gradient(circle_at_50%_40%,#ffffff,#eef0f4)]">
          <div ref={stage} className="flex size-16 items-center justify-center rounded-xl bg-gradient-to-br from-[#3b82f6] to-[#1d4ed8] text-lg font-semibold text-white shadow-lg">Aa</div>
          <span className="absolute left-2 top-1.5 max-w-[90%] truncate font-mono text-[10px] text-muted">sf-{def.name}</span>
          <span className="absolute bottom-1.5 right-2 text-[10px] text-muted">{timing ? `${timing.duration} ms · élément sélectionné` : "1200 ms · aperçu"}</span>
        </div>

        {/* timeline */}
        <div className="px-3">
          <div className="mb-1 flex items-center gap-1">
            <Button size="icon-sm" aria-label={playing ? "Pause" : "Lecture"} onClick={() => setPlaying(!playing)}>
              {playing ? <Pause className="size-3" /> : <Play className="size-3" />}
            </Button>
            <span className="text-2xs text-muted">Double-cliquez sur la piste pour ajouter une étape</span>
          </div>
          <Track frames={frames} selected={current} progress={progress}
            onSelect={(k) => setSelected(frames.indexOf(k))}
            onAdd={addAt}
            onMove={(k, offset) => {
              const next = frames.map((f) => (f === k ? { ...f, offset } : f));
              commit(next, `kf-move:${def.id}`);
              setSelected(sortKeyframes(next).findIndex((f) => f.offset === offset));
            }} />
          <div className="mt-1 flex justify-between font-mono text-[10px] text-muted"><span>0%</span><span>50%</span><span>100%</span></div>
        </div>

        {/* keyframe inspector */}
        <div className="m-2 rounded-lg border border-line p-2.5">
          <div className="mb-2 flex items-center gap-2">
            <Diamond className="size-3 fill-accent text-accent" />
            <span className="text-xs font-medium">Étape</span>
            <CommitInput value={String(current.offset)} ariaLabel="Position de l'étape (%)" suffix="%" className="w-20"
              validate={(v) => (/^\d+(\.\d+)?$/.test(v) && +v <= 100 ? undefined : "0–100")}
              onCommit={(v) => v && !frames.some((k) => k !== current && k.offset === +v) && patchCurrent({ offset: +v })} />
            <Button size="icon-sm" className="ml-auto" aria-label="Supprimer l'étape" title="Supprimer l'étape" disabled={frames.length <= 2} onClick={removeCurrent}><Trash2 className="size-3" /></Button>
          </div>
          <div className="flex flex-col gap-2">
            {KEYFRAME_PROPS.map((p) => (
              <PropControl key={p} prop={p} value={current[p]} onChange={(v, live) => patchCurrent({ [p]: v }, live ? `kf:${def.id}:${current.offset}:${p}` : undefined)} />
            ))}
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-muted">Une propriété non cochée n&apos;est pas animée à cette étape : le navigateur interpole depuis l&apos;étape voisine ou l&apos;état normal de l&apos;élément.</p>
        </div>

        <div className="flex flex-col gap-1.5 px-2 pb-3">
          <Button variant="primary" disabled={!hasSelection} onClick={() => applyToSelection(def.name)} data-testid="apply-animation">
            <Sparkles className="size-3.5" /> Appliquer à la sélection
          </Button>
          <p className="text-center text-[10px] text-muted">{usage ? `Utilisée par ${usage} élément${usage > 1 ? "s" : ""}` : "Pas encore utilisée"} · réglez durée, délai et déclencheur dans le panneau de droite</p>
        </div>
      </div>
    </div>
  );
}

function Track({ frames, selected, progress, onSelect, onAdd, onMove }: {
  frames: Keyframe[]; selected: Keyframe; progress: number;
  onSelect: (k: Keyframe) => void; onAdd: (offset: number) => void; onMove: (k: Keyframe, offset: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const offsetAt = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    return Math.round(((clientX - r.left) / r.width) * 100);
  };
  const drag = (e: React.PointerEvent, k: Keyframe) => {
    e.preventDefault();
    e.stopPropagation();
    onSelect(k);
    const taken = new Set(frames.filter((f) => f !== k).map((f) => f.offset));
    let last = k.offset;
    let current = k;
    const move = (ev: PointerEvent) => {
      const o = Math.max(0, Math.min(100, offsetAt(ev.clientX)));
      if (o === last || taken.has(o)) return;
      last = o;
      onMove(current, o);
      current = { ...current, offset: o };
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  return (
    <div ref={ref} className="relative h-9 cursor-copy rounded-md border border-line bg-panel-2" onDoubleClick={(e) => onAdd(offsetAt(e.clientX))} data-testid="timeline-track"
      role="group" aria-label="Piste de la timeline">
      {[25, 50, 75].map((g) => <div key={g} className="absolute inset-y-1 w-px bg-line" style={{ left: `${g}%` }} />)}
      <div className="pointer-events-none absolute inset-y-0 w-px bg-ok" style={{ left: `${progress * 100}%` }} />
      {frames.map((k) => (
        <button key={k.offset} type="button" aria-label={`Étape ${k.offset} %`} onPointerDown={(e) => drag(e, k)} onDoubleClick={(e) => e.stopPropagation()}
          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize p-1" style={{ left: `${k.offset}%` }}>
          <Diamond className={cn("size-3.5", k === selected ? "fill-accent text-accent" : "fill-panel-3 text-fg-2 hover:text-fg")} />
        </button>
      ))}
    </div>
  );
}

function PropControl({ prop, value, onChange }: { prop: KeyframeProp; value: number | undefined; onChange: (v: number | undefined, live?: boolean) => void }) {
  const m = PROP_META[prop];
  const k = m.scale ?? 1;
  const enabled = value !== undefined;
  const shown = enabled ? Math.round(value * k * 100) / 100 : m.rest;
  const set = (display: number, live?: boolean) => onChange(Math.max(m.min, Math.min(m.max, display)) / k, live);
  return (
    <div className={cn("flex items-center gap-2", !enabled && "opacity-60")}>
      <label className="flex w-28 shrink-0 cursor-pointer items-center gap-1.5 text-2xs text-fg-2">
        <input type="checkbox" checked={enabled} onChange={(e) => onChange(e.target.checked ? m.rest / k : undefined)} className="accent-[var(--color-accent)]" />
        {m.label}
      </label>
      <input type="range" min={m.min} max={m.max} step={m.step} value={shown} disabled={!enabled} aria-label={m.label}
        onChange={(e) => set(Number(e.target.value), true)}
        className="h-1 min-w-0 flex-1 accent-[var(--color-accent)]" />
      <div className="w-16 shrink-0">
        <CommitInput value={enabled ? String(shown) : ""} placeholder={String(m.rest)} suffix={m.unit} ariaLabel={`${m.label} (${m.unit})`}
          validate={(v) => (/^-?\d+(\.\d+)?$/.test(v) ? undefined : "nombre")}
          onCommit={(v) => (v === undefined || v === "" ? onChange(undefined) : set(Number(v)))} />
      </div>
    </div>
  );
}
