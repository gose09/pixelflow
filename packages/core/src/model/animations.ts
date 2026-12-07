/**
 * Animation timelines: built-in library + project-defined ones.
 * A timeline is a list of keyframes on animatable channels (opacity, x, y,
 * scale, rotate, blur). It compiles to a CSS `@keyframes sf-<name>` rule (export,
 * preview) and to Web Animations API keyframes (live playback in the editor).
 */
import type { Animation, AnimationDef, Keyframe, Project } from "./schema";
import { ANIMATION_PRESETS } from "./schema";

export type AnimationCategory = "entrance" | "exit" | "attention" | "loop";

export interface BuiltinAnimation {
  name: (typeof ANIMATION_PRESETS)[number];
  label: string;
  category: AnimationCategory;
  keyframes: Keyframe[];
  /** Suggested settings when applied from the library. */
  defaults: Pick<Animation, "trigger" | "duration" | "easing"> & Partial<Pick<Animation, "iterations" | "direction">>;
}

const ENTRANCE = { trigger: "scroll", duration: 600, easing: "ease-out" } as const;
const LOOP = { trigger: "load", duration: 2000, easing: "ease-in-out", iterations: 0 } as const;

export const BUILTIN_ANIMATIONS: BuiltinAnimation[] = [
  { name: "fade-in", label: "Fondu", category: "entrance", defaults: ENTRANCE, keyframes: [{ offset: 0, opacity: 0 }, { offset: 100, opacity: 1 }] },
  { name: "slide-up", label: "Glisser vers le haut", category: "entrance", defaults: ENTRANCE, keyframes: [{ offset: 0, opacity: 0, x: 0, y: 24 }, { offset: 100, opacity: 1, x: 0, y: 0 }] },
  { name: "slide-down", label: "Glisser vers le bas", category: "entrance", defaults: ENTRANCE, keyframes: [{ offset: 0, opacity: 0, x: 0, y: -24 }, { offset: 100, opacity: 1, x: 0, y: 0 }] },
  { name: "slide-left", label: "Glisser vers la gauche", category: "entrance", defaults: ENTRANCE, keyframes: [{ offset: 0, opacity: 0, x: 24, y: 0 }, { offset: 100, opacity: 1, x: 0, y: 0 }] },
  { name: "slide-right", label: "Glisser vers la droite", category: "entrance", defaults: ENTRANCE, keyframes: [{ offset: 0, opacity: 0, x: -24, y: 0 }, { offset: 100, opacity: 1, x: 0, y: 0 }] },
  { name: "scale-in", label: "Agrandir", category: "entrance", defaults: ENTRANCE, keyframes: [{ offset: 0, opacity: 0, scale: 0.95 }, { offset: 100, opacity: 1, scale: 1 }] },
  { name: "zoom-in", label: "Zoom avant", category: "entrance", defaults: ENTRANCE, keyframes: [{ offset: 0, opacity: 0, scale: 0.6 }, { offset: 100, opacity: 1, scale: 1 }] },
  { name: "zoom-out", label: "Zoom arrière", category: "entrance", defaults: ENTRANCE, keyframes: [{ offset: 0, opacity: 0, scale: 1.25 }, { offset: 100, opacity: 1, scale: 1 }] },
  { name: "blur-in", label: "Flou → net", category: "entrance", defaults: { ...ENTRANCE, duration: 800 }, keyframes: [{ offset: 0, opacity: 0, blur: 12 }, { offset: 100, opacity: 1, blur: 0 }] },
  { name: "rotate-in", label: "Rotation", category: "entrance", defaults: { ...ENTRANCE, easing: "back-out" }, keyframes: [{ offset: 0, opacity: 0, rotate: -12, scale: 0.9 }, { offset: 100, opacity: 1, rotate: 0, scale: 1 }] },
  { name: "pop", label: "Pop", category: "entrance", defaults: { ...ENTRANCE, duration: 500 }, keyframes: [{ offset: 0, opacity: 0, scale: 0.5 }, { offset: 70, opacity: 1, scale: 1.08 }, { offset: 100, scale: 1 }] },
  { name: "flip-in", label: "Bascule", category: "entrance", defaults: { ...ENTRANCE, easing: "expo-out", duration: 900 }, keyframes: [{ offset: 0, opacity: 0, y: 40, rotate: 6 }, { offset: 100, opacity: 1, y: 0, rotate: 0 }] },
  { name: "fade-out", label: "Disparition", category: "exit", defaults: { trigger: "load", duration: 600, easing: "ease-in" }, keyframes: [{ offset: 0, opacity: 1 }, { offset: 100, opacity: 0 }] },
  { name: "pulse", label: "Pulsation", category: "loop", defaults: LOOP, keyframes: [{ offset: 0, scale: 1 }, { offset: 50, scale: 1.05 }, { offset: 100, scale: 1 }] },
  { name: "float", label: "Flottement", category: "loop", defaults: { ...LOOP, duration: 3000 }, keyframes: [{ offset: 0, y: 0 }, { offset: 50, y: -10 }, { offset: 100, y: 0 }] },
  { name: "bounce", label: "Rebond", category: "loop", defaults: { ...LOOP, duration: 1000 }, keyframes: [{ offset: 0, y: 0 }, { offset: 40, y: -18 }, { offset: 60, y: -18 }, { offset: 100, y: 0 }] },
  { name: "spin", label: "Rotation continue", category: "loop", defaults: { ...LOOP, easing: "linear", duration: 1500 }, keyframes: [{ offset: 0, rotate: 0 }, { offset: 100, rotate: 360 }] },
  { name: "heartbeat", label: "Battement", category: "loop", defaults: { ...LOOP, duration: 1300 }, keyframes: [{ offset: 0, scale: 1 }, { offset: 14, scale: 1.12 }, { offset: 28, scale: 1 }, { offset: 42, scale: 1.12 }, { offset: 70, scale: 1 }, { offset: 100, scale: 1 }] },
  { name: "shake", label: "Secousse", category: "attention", defaults: { trigger: "hover", duration: 500, easing: "ease-in-out" }, keyframes: [{ offset: 0, x: 0 }, { offset: 20, x: -8 }, { offset: 40, x: 8 }, { offset: 60, x: -6 }, { offset: 80, x: 6 }, { offset: 100, x: 0 }] },
  { name: "wiggle", label: "Frétillement", category: "attention", defaults: { trigger: "hover", duration: 600, easing: "ease-in-out" }, keyframes: [{ offset: 0, rotate: 0 }, { offset: 25, rotate: -6 }, { offset: 75, rotate: 6 }, { offset: 100, rotate: 0 }] },
];

export const CATEGORY_LABELS: Record<AnimationCategory, string> = {
  entrance: "Entrées", exit: "Sorties", attention: "Attention", loop: "Boucles",
};

/** CSS timing function of each easing name. */
export const EASING_CSS: Record<Animation["easing"], string> = {
  linear: "linear",
  ease: "ease",
  "ease-in": "ease-in",
  "ease-out": "ease-out",
  "ease-in-out": "ease-in-out",
  "back-out": "cubic-bezier(0.34,1.56,0.64,1)",
  "back-in-out": "cubic-bezier(0.68,-0.6,0.32,1.6)",
  "expo-out": "cubic-bezier(0.16,1,0.3,1)",
  "expo-in-out": "cubic-bezier(0.87,0,0.13,1)",
};

export function isBuiltinAnimation(name: string): boolean {
  return (ANIMATION_PRESETS as readonly string[]).includes(name);
}

/** Keyframes of an animation name, looked up in the built-ins then the project. */
export function animationKeyframes(name: string, project?: Pick<Project, "animations">): Keyframe[] | null {
  const builtin = BUILTIN_ANIMATIONS.find((a) => a.name === name);
  if (builtin) return builtin.keyframes;
  return project?.animations.find((a) => a.name === name)?.keyframes ?? null;
}

const num = (n: number) => String(Math.round(n * 1000) / 1000);

/** CSS declarations of one keyframe (only the channels it defines). */
export function keyframeDeclarations(k: Keyframe): string[] {
  const out: string[] = [];
  if (k.opacity !== undefined) out.push(`opacity: ${num(k.opacity)}`);
  if (k.x !== undefined || k.y !== undefined) out.push(`translate: ${num(k.x ?? 0)}px ${num(k.y ?? 0)}px`);
  if (k.scale !== undefined) out.push(`scale: ${num(k.scale)}`);
  if (k.rotate !== undefined) out.push(`rotate: ${num(k.rotate)}deg`);
  if (k.blur !== undefined) out.push(`filter: blur(${num(k.blur)}px)`);
  return out;
}

export function sortKeyframes(keyframes: Keyframe[]): Keyframe[] {
  return [...keyframes].sort((a, b) => a.offset - b.offset);
}

export function keyframesRule(name: string, keyframes: Keyframe[]): string {
  const steps = sortKeyframes(keyframes).map((k) => `${num(k.offset)}% { ${keyframeDeclarations(k).join("; ")} }`);
  return `@keyframes sf-${name} { ${steps.join(" ")} }`;
}

/** All built-in keyframes (stable, used by tests and as a fallback). */
export const ANIMATION_KEYFRAMES_CSS = BUILTIN_ANIMATIONS.map((a) => keyframesRule(a.name, a.keyframes)).join("\n");

/** Keyframes CSS for a project: every built-in + the project's own timelines. */
export function projectAnimationCss(project: Pick<Project, "animations">): string {
  return [ANIMATION_KEYFRAMES_CSS, ...project.animations.map((a) => keyframesRule(a.name, a.keyframes))].join("\n");
}

/** Web Animations API keyframes (editor playback). */
export function toWaapiKeyframes(keyframes: Keyframe[]): Record<string, string | number>[] {
  return sortKeyframes(keyframes).map((k) => {
    const f: Record<string, string | number> = { offset: k.offset / 100 };
    if (k.opacity !== undefined) f.opacity = k.opacity;
    if (k.x !== undefined || k.y !== undefined) f.translate = `${k.x ?? 0}px ${k.y ?? 0}px`;
    if (k.scale !== undefined) f.scale = String(k.scale);
    if (k.rotate !== undefined) f.rotate = `${k.rotate}deg`;
    if (k.blur !== undefined) f.filter = `blur(${k.blur}px)`;
    return f;
  });
}

/** Web Animations API timing for a node animation. */
export function toWaapiTiming(a: Animation): KeyframeAnimationOptions {
  return {
    duration: a.duration,
    delay: a.delay,
    easing: EASING_CSS[a.easing],
    iterations: a.iterations === 0 ? Infinity : (a.iterations ?? 1),
    direction: a.direction ?? "normal",
    fill: "both",
  };
}

/** A fresh, valid custom timeline. */
export function defaultAnimationDef(id: string, name: string, label: string): AnimationDef {
  return { id, name, label, keyframes: [{ offset: 0, opacity: 0, y: 24 }, { offset: 100, opacity: 1, y: 0 }] };
}

/** "Mon effet" → "mon-effet" (unique among built-ins and existing names). */
export function animationNameFrom(label: string, taken: Iterable<string>): string {
  const base = label.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").replace(/^[^a-z]+/, "").slice(0, 32) || "animation";
  const used = new Set([...taken, ...ANIMATION_PRESETS]);
  let name = base;
  for (let i = 2; used.has(name); i++) name = `${base}-${i}`;
  return name;
}
