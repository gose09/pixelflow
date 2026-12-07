import { describe, expect, it } from "vitest";
import { createThemeContext } from "../tailwind/values";
import { animationClasses, nodeClasses, parseClassList } from "../tailwind/node-classes";
import { BUILTIN_ANIMATIONS, keyframesRule, projectAnimationCss, toWaapiKeyframes } from "./animations";
import { createNode, createProject, DEFAULT_BREAKPOINTS } from "./factory";
import { loadProject } from "./migrate";
import { addAnimationDef, removeAnimationDef, renameAnimationDef, staggerChildren } from "./operations";
import { ANIMATION_PRESETS, type Animation } from "./schema";

const ctx = createThemeContext({ colors: {}, fonts: {} });
const roundTrip = (a: Animation) => parseClassList(animationClasses(a), DEFAULT_BREAKPOINTS, ctx);

describe("animations", () => {
  it("every built-in preset has keyframes", () => {
    expect(BUILTIN_ANIMATIONS.map((a) => a.name).sort()).toEqual([...ANIMATION_PRESETS].sort());
  });

  it("keeps the v1 class format for simple animations", () => {
    expect(animationClasses({ preset: "slide-up", trigger: "scroll", duration: 600, delay: 100, easing: "ease-out" })).toEqual([
      "animate-[sf-slide-up_600ms_ease-out_100ms_both]", "motion-reduce:animate-none",
      "[animation-timeline:view()]", "[animation-range:entry_0%_cover_30%]",
    ]);
  });

  const cases: Animation[] = [
    { preset: "fade-in", trigger: "load", duration: 600, delay: 0, easing: "ease-out" },
    { preset: "slide-up", trigger: "scroll", duration: 800, delay: 150, easing: "expo-out" },
    { preset: "float", trigger: "load", duration: 3000, delay: 0, easing: "ease-in-out", iterations: 0, direction: "alternate" },
    { preset: "spin", trigger: "load", duration: 1500, delay: 0, easing: "linear", iterations: 3 },
    { preset: "zoom-in", trigger: "scrub", duration: 1000, delay: 0, easing: "linear" },
    { preset: "shake", trigger: "hover", duration: 500, delay: 0, easing: "back-in-out", direction: "reverse" },
    { preset: "mon-effet-2", trigger: "load", duration: 900, delay: 50, easing: "back-out" },
  ];
  it.each(cases)("round-trips $preset ($trigger)", (a) => {
    const parsed = roundTrip(a);
    expect(parsed.animation).toEqual(a);
    expect(parsed.extraClasses).toEqual([]);
  });

  it("generates hover animations with a motion-safe variant", () => {
    expect(animationClasses(cases[5]!)).toEqual(["motion-safe:hover:animate-[sf-shake_500ms_cubic-bezier(0.68,-0.6,0.32,1.6)_0ms_reverse_both]"]);
  });

  it("preserves orphan scroll helpers", () => {
    const p = parseClassList(["[animation-timeline:view()]", "motion-reduce:animate-none"], DEFAULT_BREAKPOINTS, ctx);
    expect(p.animation).toBeUndefined();
    expect(p.extraClasses.sort()).toEqual(["[animation-timeline:view()]", "motion-reduce:animate-none"]);
  });

  it("compiles keyframes to CSS and WAAPI", () => {
    const kf = [{ offset: 100, opacity: 1, y: 0 }, { offset: 0, opacity: 0, y: 24, blur: 4 }, { offset: 50, rotate: 10, scale: 1.1 }];
    expect(keyframesRule("demo", kf)).toBe(
      "@keyframes sf-demo { 0% { opacity: 0; translate: 0px 24px; filter: blur(4px) } 50% { scale: 1.1; rotate: 10deg } 100% { opacity: 1; translate: 0px 0px } }",
    );
    expect(toWaapiKeyframes(kf)[0]).toEqual({ offset: 0, opacity: 0, translate: "0px 24px", filter: "blur(4px)" });
  });

  it("manages project timelines and keeps references in sync", () => {
    const project = createProject("A");
    const page = project.pages[0]!;
    const def = addAnimationDef(project, "Mon Éffet");
    expect(def.name).toBe("mon-effet");
    expect(addAnimationDef(project, "Mon effet").name).toBe("mon-effet-2");
    expect(addAnimationDef(project, "Fade in").name).toBe("fade-in-2");
    page.nodes[page.rootId]!.animation = { preset: "mon-effet", trigger: "load", duration: 500, delay: 0, easing: "ease" };
    expect(projectAnimationCss(project)).toContain("@keyframes sf-mon-effet {");

    renameAnimationDef(project, def.id, "Entrée héro");
    expect(page.nodes[page.rootId]!.animation!.preset).toBe("entree-hero");
    expect(loadProject(JSON.parse(JSON.stringify(project))).animations).toHaveLength(3);

    expect(removeAnimationDef(project, def.id)).toBe(1);
    expect(page.nodes[page.rootId]!.animation).toBeUndefined();
  });

  it("rejects timelines that shadow a built-in", () => {
    const project = createProject("A");
    project.animations.push({ id: "x1", name: "fade-in", label: "x", keyframes: [{ offset: 0 }, { offset: 100 }] });
    expect(() => loadProject(project)).toThrow();
  });

  it("staggers an animation over children", () => {
    const project = createProject("A");
    const page = project.pages[0]!;
    const root = page.nodes[page.rootId]!;
    for (let i = 0; i < 3; i++) {
      const c = createNode("text");
      page.nodes[c.id] = c;
      root.children.push(c.id);
    }
    root.animation = { preset: "slide-up", trigger: "scroll", duration: 600, delay: 100, easing: "ease-out" };
    expect(staggerChildren(page, root.id, 120)).toBe(3);
    expect(root.children.map((c) => page.nodes[c]!.animation!.delay)).toEqual([100, 220, 340]);
    expect(root.animation).toBeUndefined();
    expect(nodeClasses(page.nodes[root.children[2]!]!, project.breakpoints)[0]).toBe("animate-[sf-slide-up_600ms_ease-out_340ms_both]");
  });
});
