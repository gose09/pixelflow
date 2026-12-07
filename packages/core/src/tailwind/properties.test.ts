import { describe, expect, it } from "vitest";
import { DEFAULT_BREAKPOINTS } from "../model/factory";
import type { Style } from "../model/schema";
import { nodeClasses, parseClassList, resolveStyle } from "./node-classes";
import { parseClass, styleToClasses, styleToCss } from "./properties";
import { createThemeContext } from "./values";

const ctx = createThemeContext({ colors: { primary: "#2563eb" }, fonts: { heading: "Inter, sans-serif" } });

function roundTrip(style: Style): Style {
  const parsed = parseClassList(styleToClasses(style), [], ctx);
  expect(parsed.extraClasses).toEqual([]);
  return parsed.style;
}

describe("style <-> classes", () => {
  it("generates the canonical button example", () => {
    const style: Style = {
      backgroundColor: "#2563eb", color: "white",
      paddingTop: "12px", paddingBottom: "12px", paddingLeft: "24px", paddingRight: "24px",
      borderRadius: "lg",
    };
    expect(styleToClasses(style).join(" ")).toBe("px-6 py-3 text-white bg-[#2563eb] rounded-lg");
    expect(roundTrip(style)).toEqual(style);
  });

  it.each<[string, Style]>([
    ["layout", { display: "flex", flexDirection: "column", justifyContent: "space-between", alignItems: "center", gap: "16px", flexWrap: "wrap" }],
    ["grid", { display: "grid", gridTemplateColumns: "3", gridColumn: "full" }],
    ["sizes", { width: "full", height: "320px", minHeight: "screen", maxWidth: "7xl", minWidth: "1/2", maxHeight: "13px" }],
    ["position", { position: "absolute", top: "0px", left: "-8px", right: "full", zIndex: "10", overflow: "hidden", order: "2" }],
    ["margins", { marginTop: "auto", marginBottom: "auto", marginLeft: "4px", marginRight: "6px" }],
    ["padding all", { paddingTop: "2px", paddingRight: "2px", paddingBottom: "2px", paddingLeft: "2px" }],
    ["typography", { fontFamily: "heading", fontSize: "4xl", fontWeight: "semibold", lineHeight: "tight", letterSpacing: "tight", textAlign: "center", textTransform: "uppercase", fontStyle: "italic", textDecoration: "underline" }],
    ["arbitrary typography", { fontSize: "18px", fontWeight: "650", lineHeight: "1.4", letterSpacing: "0.02em", fontFamily: "Georgia, serif" }],
    ["colors", { color: "zinc-900", backgroundColor: "black/50", borderColor: "primary" }],
    ["gradient", { gradientDirection: "to-r", gradientFrom: "indigo-500", gradientTo: "#ec4899" }],
    ["border", { borderWidth: "1px", borderStyle: "dashed", borderRadius: "full", boxShadow: "xl", borderTopWidth: "2px", borderBottomWidth: "1px" }],
    ["effects", { opacity: "75", scale: "105", translateY: "-4px", transition: "all", duration: "300", ease: "out", cursor: "pointer" }],
    ["media", { aspectRatio: "video", objectFit: "cover" }],
    ["arbitrary shadow", { boxShadow: "0 0 0 1px rgb(0 0 0 / 0.1)" }],
  ])("round-trips %s", (_name, style) => {
    expect(roundTrip(style)).toEqual(style);
  });

  it("disambiguates text-/border- utilities", () => {
    expect(parseClass("text-lg", ctx)).toEqual([["fontSize", "lg"]]);
    expect(parseClass("text-center", ctx)).toEqual([["textAlign", "center"]]);
    expect(parseClass("text-red-500", ctx)).toEqual([["color", "red-500"]]);
    expect(parseClass("text-[22px]", ctx)).toEqual([["fontSize", "22px"]]);
    expect(parseClass("text-[#fff]", ctx)).toEqual([["color", "#fff"]]);
    expect(parseClass("border-2", ctx)).toEqual([["borderWidth", "2px"]]);
    expect(parseClass("border-red-500", ctx)).toEqual([["borderColor", "red-500"]]);
    expect(parseClass("border-teal-500", ctx)).toEqual([["borderColor", "teal-500"]]);
    expect(parseClass("text-unknowncolor", ctx)).toBeNull();
  });

  it("expands box shorthands with later classes overriding", () => {
    const parsed = parseClassList(["p-4", "pt-2", "-mx-2"], [], ctx);
    expect(parsed.style).toEqual({
      paddingTop: "8px", paddingRight: "16px", paddingBottom: "16px", paddingLeft: "16px",
      marginLeft: "-8px", marginRight: "-8px",
    });
  });

  it("converts styles to canvas CSS", () => {
    const css = styleToCss({ fontSize: "lg", paddingTop: "12px", backgroundColor: "primary", borderRadius: "lg", gridTemplateColumns: "3", width: "1/2" }, ctx);
    expect(css).toMatchObject({
      fontSize: "1.125rem", lineHeight: "calc(1.75 / 1.125)", paddingTop: "12px",
      backgroundColor: "#2563eb", borderRadius: "0.5rem", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", width: "calc(1/2 * 100%)",
    });
  });
});

describe("node classes with variants", () => {
  const node = {
    style: { display: "grid", gridTemplateColumns: "3", gap: "16px" },
    hover: { backgroundColor: "blue-700" },
    responsive: { tablet: { gridTemplateColumns: "2" }, mobile: { gridTemplateColumns: "1" } },
    animation: { preset: "fade-in" as const, trigger: "scroll" as const, duration: 600, delay: 100, easing: "ease-out" as const },
    extraClasses: ["supports-[display:grid]:grid"],
  };

  it("generates desktop-first responsive classes", () => {
    expect(nodeClasses(node, DEFAULT_BREAKPOINTS).join(" ")).toBe(
      "grid grid-cols-3 gap-4 hover:bg-blue-700 max-lg:grid-cols-2 max-md:grid-cols-1 " +
        "animate-[sf-fade-in_600ms_ease-out_100ms_both] motion-reduce:animate-none [animation-timeline:view()] [animation-range:entry_0%_cover_30%] " +
        "supports-[display:grid]:grid",
    );
  });

  it("parses them back losslessly", () => {
    const parsed = parseClassList(nodeClasses(node, DEFAULT_BREAKPOINTS), DEFAULT_BREAKPOINTS, ctx);
    expect(parsed.style).toEqual(node.style);
    expect(parsed.hover).toEqual(node.hover);
    expect(parsed.responsive).toEqual(node.responsive);
    expect(parsed.animation).toEqual(node.animation);
    expect(parsed.extraClasses).toEqual(node.extraClasses);
  });

  it("preserves mobile-first variants with a warning", () => {
    const parsed = parseClassList(["md:grid-cols-2"], DEFAULT_BREAKPOINTS, ctx);
    expect(parsed.extraClasses).toEqual(["md:grid-cols-2"]);
    expect(parsed.diagnostics[0]?.severity).toBe("warning");
  });

  it("resolves the cascade per viewport", () => {
    expect(resolveStyle(node, 1280, DEFAULT_BREAKPOINTS).gridTemplateColumns).toBe("3");
    expect(resolveStyle(node, 768, DEFAULT_BREAKPOINTS).gridTemplateColumns).toBe("2");
    expect(resolveStyle(node, 375, DEFAULT_BREAKPOINTS).gridTemplateColumns).toBe("1");
  });
});
