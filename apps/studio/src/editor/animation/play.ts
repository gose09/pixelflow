/**
 * Live playback of animations on the editor canvas with the Web Animations API.
 * The design itself is never modified: playback is transient (fill: none) and
 * infinite loops are capped so the canvas comes back to rest.
 */
import { animationKeyframes, toWaapiKeyframes, toWaapiTiming, type Animation, type Keyframe as SFKeyframe, type Page, type Project } from "@studioflow/core";

const LOOP_CAP = 3;

function canvasElement(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-sf-frame] [data-sf-id="${CSS.escape(id)}"]`);
}

/** Play keyframes on an element. Returns the Animation, or null when it cannot run. */
export function playKeyframes(el: Element, keyframes: SFKeyframe[], a: Animation): globalThis.Animation | null {
  if (typeof el.animate !== "function") return null;
  for (const running of el.getAnimations()) running.cancel();
  const timing = toWaapiTiming(a);
  if (timing.iterations === Infinity) timing.iterations = LOOP_CAP;
  return el.animate(toWaapiKeyframes(keyframes) as globalThis.Keyframe[], { ...timing, fill: "none" });
}

export function playNode(project: Project, nodeId: string, a: Animation): boolean {
  const el = canvasElement(nodeId);
  const kf = animationKeyframes(a.preset, project);
  if (!el || !kf) return false;
  return !!playKeyframes(el, kf, { ...a, delay: Math.min(a.delay, 1500) });
}

/** Play every animation of the page (hover ones included), respecting delays. */
export function playPage(project: Project, page: Page): number {
  let count = 0;
  for (const n of Object.values(page.nodes)) {
    if (n.animation && playNode(project, n.id, n.animation)) count++;
  }
  return count;
}
