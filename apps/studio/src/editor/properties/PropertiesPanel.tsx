"use client";
import {
  ANIMATION_PRESETS, CLASS_RE, ICON_NAMES, TW_THEME, parseClassList, renameNode, setAnimation, setProp, setStyle, setTag,
  type Animation, type SFNode,
} from "@studioflow/core";
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, ArrowDown, ArrowRight, Columns3, Eye, Image as ImageIcon, MousePointer2,
  Rows3, Square, X,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { CommitInput, Row, Segmented, Select, TextInput } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { currentPage, styleTargetOf, themeOf, useEditor } from "../store";
import { BoxModel, ColorField, PanelDatalists, Section, StyleInput, StyleSegmented, StyleSelect } from "./controls";
import { useStyleField } from "./useStyle";

const TEXTUAL = new Set<SFNode["type"]>(["heading", "text", "button", "link", "label", "container", "form", "input", "textarea"]);

export function PropertiesPanel() {
  const page = useEditor((s) => currentPage(s));
  const selection = useEditor((s) => s.selection);
  const nodes = selection.map((id) => page?.nodes[id]).filter((n): n is SFNode => !!n);
  const node = nodes[0];

  if (!page || !node) return <EmptyState />;
  const disabled = !!page.codeOverride;
  const display = node.style.display;

  return (
    <div className={cn("flex h-full flex-col", disabled && "pointer-events-none opacity-50")} data-testid="properties">
      <PanelDatalists />
      <Header nodes={nodes} />
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        {nodes.length === 1 && <ContentSection node={node} />}
        <Section title="Layout">
          <StyleSegmented k="display" label="Display" options={[
            { value: "block", label: <Square className="size-3" />, title: "Block" },
            { value: "flex", label: <Rows3 className="size-3 rotate-90" />, title: "Flex" },
            { value: "grid", label: <Columns3 className="size-3" />, title: "Grid" },
            { value: "inline-block", label: "IB", title: "Inline block" },
            { value: "none", label: <Eye className="size-3 opacity-40" />, title: "Hidden (display: none)" },
          ]} />
          <FlexGridControls display={display} />
          <StyleSelect k="position" label="Position" options={["static", "relative", "absolute", "fixed", "sticky"].map((v) => ({ value: v, label: v }))} />
          <PositionInsets />
          <div className="grid grid-cols-2 gap-1.5">
            <StyleInput k="zIndex" label="Z-index" />
            <StyleInput k="order" label="Order" />
          </div>
          <StyleSelect k="overflow" label="Overflow" options={["visible", "hidden", "auto", "scroll", "clip"].map((v) => ({ value: v, label: v }))} />
          <StyleSelect k="flex" label="Flex item" options={[{ value: "1", label: "Fill (flex-1)" }, { value: "auto", label: "Auto" }, { value: "none", label: "None" }, { value: "initial", label: "Initial" }]} />
          <StyleInput k="gridColumn" label="Col span" />
        </Section>
        <Section title="Size">
          <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
            <StyleInput k="width" label="W" list="sf-size" />
            <StyleInput k="height" label="H" list="sf-size" />
            <StyleInput k="minWidth" label="Min W" list="sf-size" />
            <StyleInput k="minHeight" label="Min H" list="sf-size" />
            <StyleInput k="maxWidth" label="Max W" list="sf-size" />
            <StyleInput k="maxHeight" label="Max H" list="sf-size" />
          </div>
          {(node.type === "image" || node.type === "video") && (
            <>
              <StyleSelect k="objectFit" label="Fit" options={["cover", "contain", "fill", "none", "scale-down"].map((v) => ({ value: v, label: v }))} />
            </>
          )}
          <StyleInput k="aspectRatio" label="Ratio" />
        </Section>
        <Section title="Spacing">
          <BoxModel />
        </Section>
        {TEXTUAL.has(node.type) && <TypographySection />}
        <Section title="Fill">
          <ColorField k="backgroundColor" label="Background" />
          <StyleSelect k="gradientDirection" label="Gradient" options={[
            ["to-r", "→ Right"], ["to-l", "← Left"], ["to-b", "↓ Bottom"], ["to-t", "↑ Top"], ["to-br", "↘ Bottom right"], ["to-bl", "↙ Bottom left"], ["to-tr", "↗ Top right"], ["to-tl", "↖ Top left"],
          ].map(([value, label]) => ({ value: value!, label: label! }))} />
          {nodes.some((n) => n.style.gradientDirection) && (
            <>
              <ColorField k="gradientFrom" label="From" />
              <ColorField k="gradientTo" label="To" />
            </>
          )}
          <StyleInput k="opacity" label="Opacity %" />
        </Section>
        <Section title="Border">
          <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
            <StyleInput k="borderWidth" label="Width" />
            <StyleInput k="borderRadius" label="Radius" list="sf-radius" />
            <StyleInput k="borderTopWidth" label="Top" />
            <StyleInput k="borderBottomWidth" label="Bottom" />
          </div>
          <StyleSelect k="borderStyle" label="Style" options={["solid", "dashed", "dotted", "double", "none"].map((v) => ({ value: v, label: v }))} />
          <ColorField k="borderColor" label="Color" />
          <StyleInput k="boxShadow" label="Shadow" list="sf-shadow" />
        </Section>
        <Section title="Effects & interaction" defaultOpen={false}>
          <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
            <StyleInput k="scale" label="Scale %" />
            <StyleInput k="translateY" label="Move Y" />
          </div>
          <StyleSelect k="transition" label="Transition" options={["default", "all", "colors", "opacity", "shadow", "transform", "none"].map((v) => ({ value: v, label: v }))} />
          <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
            <StyleInput k="duration" label="Ms" />
            <StyleSelect k="ease" label="Ease" options={["linear", "in", "out", "in-out"].map((v) => ({ value: v, label: v }))} />
          </div>
          <StyleSelect k="cursor" label="Cursor" options={["pointer", "default", "text", "move", "grab", "not-allowed"].map((v) => ({ value: v, label: v }))} />
        </Section>
        {nodes.length === 1 && <AnimationSection node={node} />}
        {nodes.length === 1 && <ClassesSection node={node} />}
      </div>
    </div>
  );
}

function Header({ nodes }: { nodes: SFNode[] }) {
  const node = nodes[0]!;
  const viewportId = useEditor((s) => s.viewportId);
  const styleState = useEditor((s) => s.styleState);
  const project = useEditor((s) => s.project);
  const target = styleTargetOf({ viewportId, styleState });
  const bp = project?.breakpoints.find((b) => b.id === viewportId);
  const tagOptions =
    node.type === "container" ? ["div", "section", "header", "footer", "nav", "main", "article", "aside", "ul", "ol", "li", "figure"]
    : node.type === "heading" ? ["h1", "h2", "h3", "h4", "h5", "h6"]
    : node.type === "text" ? ["p", "span", "div", "blockquote", "li", "small", "strong", "em", "figcaption"] : null;
  const isRoot = useEditor((s) => currentPage(s)?.rootId === node.id);

  return (
    <div className="flex flex-col gap-2 border-b border-line p-3">
      {nodes.length === 1 ? (
        <div className="flex items-center gap-1.5">
          <CommitInput
            value={node.name}
            placeholder={node.type}
            ariaLabel="Layer name"
            className="flex-1 [&_input]:text-xs [&_input]:font-medium"
            onCommit={(v) => useEditor.getState().commit("Rename", (_p, pg) => renameNode(pg, node.id, v ?? ""))}
          />
          {tagOptions && !isRoot && (
            <Select aria-label="HTML tag" className="w-20 font-mono" value={node.tag ?? tagOptions[0]} onChange={(e) => useEditor.getState().commit("Change tag", (_p, pg) => setTag(pg, node.id, e.target.value))}>
              {tagOptions.map((t) => <option key={t} value={t}>{`<${t}>`}</option>)}
            </Select>
          )}
        </div>
      ) : (
        <p className="text-xs font-medium">{nodes.length} elements selected</p>
      )}
      <div className="flex items-center gap-1.5">
        <span
          className={cn(
            "flex h-6 flex-1 items-center gap-1.5 truncate rounded-md px-2 text-2xs font-medium",
            target.kind === "base" ? "bg-panel-3 text-fg-2" : target.kind === "hover" ? "bg-fuchsia-500/15 text-fuchsia-300" : "bg-warn/15 text-warn",
          )}
          title="Style changes are written to this level"
        >
          <span className="size-1.5 rounded-full bg-current" />
          {target.kind === "base" ? "Desktop · all sizes" : target.kind === "hover" ? "Hover state" : `${bp?.label} · < ${bp?.below}px`}
        </span>
        <Segmented
          className="w-28"
          value={styleState}
          onChange={(v) => useEditor.getState().set("styleState", v)}
          options={[{ value: "default", label: "Default", title: "Default state" }, { value: "hover", label: <><MousePointer2 className="mr-0.5 size-3" />Hover</>, title: "Hover state (desktop)" }]}
        />
      </div>
    </div>
  );
}

function FlexGridControls({ display }: { display: string | undefined }) {
  const d = useStyleField("display");
  const effective = d.value ?? d.inherited ?? display;
  if (effective === "flex" || effective === "inline-flex") {
    return (
      <>
        <StyleSegmented k="flexDirection" label="Direction" options={[
          { value: "row", label: <ArrowRight className="size-3" />, title: "Row" },
          { value: "column", label: <ArrowDown className="size-3" />, title: "Column" },
          { value: "row-reverse", label: <ArrowRight className="size-3 rotate-180" />, title: "Row reverse" },
          { value: "column-reverse", label: <ArrowDown className="size-3 rotate-180" />, title: "Column reverse" },
        ]} />
        <StyleSelect k="justifyContent" label="Justify" options={[
          ["flex-start", "Start"], ["center", "Center"], ["flex-end", "End"], ["space-between", "Space between"], ["space-around", "Space around"], ["space-evenly", "Space evenly"],
        ].map(([value, label]) => ({ value: value!, label: label! }))} />
        <StyleSelect k="alignItems" label="Align" options={[
          ["flex-start", "Start"], ["center", "Center"], ["flex-end", "End"], ["stretch", "Stretch"], ["baseline", "Baseline"],
        ].map(([value, label]) => ({ value: value!, label: label! }))} />
        <StyleSelect k="flexWrap" label="Wrap" options={[{ value: "nowrap", label: "No wrap" }, { value: "wrap", label: "Wrap" }, { value: "wrap-reverse", label: "Wrap reverse" }]} />
        <StyleInput k="gap" label="Gap" list="sf-spacing" />
      </>
    );
  }
  if (effective === "grid") {
    return (
      <>
        <StyleInput k="gridTemplateColumns" label="Columns" />
        <StyleInput k="gap" label="Gap" list="sf-spacing" />
        <StyleSelect k="alignItems" label="Align" options={[{ value: "flex-start", label: "Start" }, { value: "center", label: "Center" }, { value: "flex-end", label: "End" }, { value: "stretch", label: "Stretch" }]} />
      </>
    );
  }
  return null;
}

function PositionInsets() {
  const pos = useStyleField("position");
  const p = pos.value ?? pos.inherited;
  if (!p || p === "static") return null;
  return (
    <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
      <StyleInput k="top" label="Top" />
      <StyleInput k="right" label="Right" />
      <StyleInput k="bottom" label="Bottom" />
      <StyleInput k="left" label="Left" />
    </div>
  );
}

function TypographySection() {
  return (
    <Section title="Typography">
      <StyleInput k="fontFamily" label="Font" list="sf-fonts" />
      <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
        <StyleInput k="fontSize" label="Size" list="sf-font-size" />
        <StyleSelect k="fontWeight" label="Weight" options={Object.entries(TW_THEME.fontWeight).map(([k, v]) => ({ value: k, label: `${v} ${k}` }))} />
        <StyleInput k="lineHeight" label="Line H" list="sf-leading" />
        <StyleInput k="letterSpacing" label="Letter" list="sf-tracking" />
      </div>
      <StyleSegmented k="textAlign" label="Align" options={[
        { value: "left", label: <AlignLeft className="size-3" />, title: "Left" },
        { value: "center", label: <AlignCenter className="size-3" />, title: "Center" },
        { value: "right", label: <AlignRight className="size-3" />, title: "Right" },
        { value: "justify", label: <AlignJustify className="size-3" />, title: "Justify" },
      ]} />
      <ColorField k="color" label="Color" />
      <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
        <StyleSelect k="textTransform" label="Case" options={[{ value: "uppercase", label: "UPPER" }, { value: "lowercase", label: "lower" }, { value: "capitalize", label: "Title" }, { value: "none", label: "None" }]} />
        <StyleSelect k="textDecoration" label="Decor." options={[{ value: "underline", label: "Underline" }, { value: "line-through", label: "Strike" }, { value: "none", label: "None" }]} />
      </div>
      <StyleSelect k="fontStyle" label="Style" options={[{ value: "italic", label: "Italic" }, { value: "normal", label: "Normal" }]} />
    </Section>
  );
}

function PropInput({ node, prop, label, multiline, placeholder, list }: { node: SFNode; prop: string; label: string; multiline?: boolean; placeholder?: string; list?: string }) {
  const commit = (v: string | undefined) =>
    useEditor.getState().commit(`Set ${prop}`, (_p, pg) => setProp(pg, node.id, prop, v), { coalesce: `prop:${prop}:${node.id}` });
  if (multiline) {
    return (
      <Row label={label}>
        <textarea
          aria-label={label}
          defaultValue={node.props[prop] ?? ""}
          key={`${node.id}:${node.props[prop]}`}
          rows={3}
          onBlur={(e) => e.target.value !== (node.props[prop] ?? "") && commit(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          className="w-full resize-y rounded-md border border-transparent bg-panel-3 px-1.5 py-1 text-2xs text-fg outline-none hover:border-line-strong focus:border-accent"
        />
      </Row>
    );
  }
  return (
    <Row label={label}>
      <CommitInput value={node.props[prop]} placeholder={placeholder} onCommit={commit} ariaLabel={label} className="flex-1" list={list} />
    </Row>
  );
}

function ContentSection({ node }: { node: SFNode }) {
  const project = useEditor((s) => s.project);
  const pages = project?.pages ?? [];
  const images = project?.assets.filter((a) => a.kind === "image") ?? [];
  const videos = project?.assets.filter((a) => a.kind === "video") ?? [];
  const items: ReactNode[] = [];
  const hasText = ["heading", "text", "label"].includes(node.type) || (["button", "link"].includes(node.type) && node.props.text !== undefined);
  if (hasText) items.push(<PropInput key="text" node={node} prop="text" label="Text" multiline />);
  if (node.type === "link") {
    items.push(
      <datalist key="dl" id="sf-routes">{pages.map((p) => <option key={p.id} value={p.path}>{p.name}</option>)}</datalist>,
      <PropInput key="href" node={node} prop="href" label="Link" placeholder="https:// or /page" list="sf-routes" />,
      <Row key="target" label="Open">
        <Segmented className="flex-1" value={node.props.target === "_blank" ? "_blank" : "_self"}
          onChange={(v) => useEditor.getState().commit("Link target", (_p, pg) => setProp(pg, node.id, "target", v === "_blank" ? "_blank" : undefined))}
          options={[{ value: "_self", label: "Same tab", title: "Same tab" }, { value: "_blank", label: "New tab", title: "New tab" }]} />
      </Row>,
    );
  }
  if (node.type === "image") {
    items.push(
      <Row key="src" label="Source">
        <Select aria-label="Image asset" value={node.props.src ?? ""} onChange={(e) => useEditor.getState().commit("Set image", (_p, pg) => setProp(pg, node.id, "src", e.target.value))}>
          <option value="/assets/placeholder.svg">Placeholder</option>
          {images.map((a) => <option key={a.id} value={`/assets/${a.fileName}`}>{a.name}</option>)}
          {node.props.src && !node.props.src.startsWith("/assets/") && <option value={node.props.src}>{node.props.src}</option>}
        </Select>
      </Row>,
      <PropInput key="url" node={node} prop="src" label="URL" placeholder="https://…" />,
      <PropInput key="alt" node={node} prop="alt" label="Alt text" placeholder="Describe the image" />,
    );
  }
  if (node.type === "video") {
    items.push(
      <Row key="vsrc" label="Source">
        <Select aria-label="Video asset" value={node.props.src ?? ""} onChange={(e) => useEditor.getState().commit("Set video", (_p, pg) => setProp(pg, node.id, "src", e.target.value || undefined))}>
          <option value="">—</option>
          {videos.map((a) => <option key={a.id} value={`/assets/${a.fileName}`}>{a.name}</option>)}
        </Select>
      </Row>,
      <Row key="flags" label="Options">
        <div className="flex flex-wrap gap-1">
          {(["controls", "autoPlay", "muted", "loop"] as const).map((p) => (
            <Button key={p} size="sm" variant="subtle" active={node.props[p] === "true"}
              onClick={() => useEditor.getState().commit(`Toggle ${p}`, (_x, pg) => setProp(pg, node.id, p, node.props[p] === "true" ? undefined : "true"))}>
              {p}
            </Button>
          ))}
        </div>
      </Row>,
    );
  }
  if (node.type === "icon") {
    items.push(
      <Row key="icon" label="Icon">
        <Select aria-label="Icon" value={node.props.icon} onChange={(e) => useEditor.getState().commit("Set icon", (_p, pg) => setProp(pg, node.id, "icon", e.target.value))}>
          {ICON_NAMES.map((n) => <option key={n} value={n}>{n}</option>)}
        </Select>
      </Row>,
    );
  }
  if (node.type === "input" || node.type === "textarea") {
    if (node.type === "input")
      items.push(
        <Row key="itype" label="Type">
          <Select aria-label="Input type" value={node.props.inputType ?? "text"} onChange={(e) => useEditor.getState().commit("Input type", (_p, pg) => setProp(pg, node.id, "inputType", e.target.value))}>
            {["text", "email", "tel", "url", "password", "number", "date", "search"].map((t) => <option key={t}>{t}</option>)}
          </Select>
        </Row>,
      );
    items.push(<PropInput key="name" node={node} prop="name" label="Name" />, <PropInput key="ph" node={node} prop="placeholder" label="Placeholder" />);
  }
  if (node.type === "button") {
    items.push(
      <Row key="btype" label="Type">
        <Segmented className="flex-1" value={node.props.buttonType ?? "button"}
          onChange={(v) => useEditor.getState().commit("Button type", (_p, pg) => setProp(pg, node.id, "buttonType", v === "button" ? undefined : v))}
          options={[{ value: "button", label: "button", title: "Button" }, { value: "submit", label: "submit", title: "Submit" }]} />
      </Row>,
    );
  }
  if (node.type === "label") items.push(<PropInput key="for" node={node} prop="htmlFor" label="For (id)" />);
  items.push(<PropInput key="id" node={node} prop="elementId" label="HTML id" placeholder="anchor-id" />, <PropInput key="aria" node={node} prop="ariaLabel" label="Aria label" />);
  return <Section title="Content">{items}</Section>;
}

function AnimationSection({ node }: { node: SFNode }) {
  const a = node.animation;
  const update = (patch: Partial<Animation> | null) =>
    useEditor.getState().commit("Animation", (_p, pg) =>
      setAnimation(pg, node.id, patch === null ? undefined : { preset: "fade-in", trigger: "scroll", duration: 600, delay: 0, easing: "ease-out", ...a, ...patch }),
    { coalesce: `anim:${node.id}` });
  return (
    <Section title="Animation" defaultOpen={!!a} actions={a ? <Button size="sm" onClick={() => update(null)} aria-label="Remove animation"><X className="size-3" /></Button> : undefined}>
      <Row label="Preset">
        <Select aria-label="Animation preset" value={a?.preset ?? ""} onChange={(e) => update(e.target.value ? { preset: e.target.value as Animation["preset"] } : null)}>
          <option value="">None</option>
          {ANIMATION_PRESETS.map((p) => <option key={p} value={p}>{p}</option>)}
        </Select>
      </Row>
      {a && (
        <>
          <Row label="Trigger">
            <Segmented className="flex-1" value={a.trigger} onChange={(v) => update({ trigger: v })}
              options={[{ value: "load", label: "On load", title: "When the page loads" }, { value: "scroll", label: "On scroll", title: "When scrolled into view (CSS scroll-driven)" }]} />
          </Row>
          <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
            <Row label="Duration"><CommitInput value={String(a.duration)} onCommit={(v) => v && /^\d+$/.test(v) && update({ duration: Math.min(10000, Math.max(50, Number(v))) })} ariaLabel="Duration ms" /></Row>
            <Row label="Delay"><CommitInput value={String(a.delay)} onCommit={(v) => update({ delay: v && /^\d+$/.test(v) ? Math.min(10000, Number(v)) : 0 })} ariaLabel="Delay ms" /></Row>
          </div>
          <Row label="Easing">
            <Select aria-label="Easing" value={a.easing} onChange={(e) => update({ easing: e.target.value as Animation["easing"] })}>
              {["linear", "ease-in", "ease-out", "ease-in-out"].map((v) => <option key={v}>{v}</option>)}
            </Select>
          </Row>
          <p className="text-2xs leading-relaxed text-muted">Plays in Preview and export. <code>prefers-reduced-motion</code> disables it automatically.</p>
        </>
      )}
    </Section>
  );
}

/** Raw Tailwind classes: parsed into visual styles when possible, otherwise preserved. */
function ClassesSection({ node }: { node: SFNode }) {
  const [draft, setDraft] = useState("");
  const project = useEditor((s) => s.project)!;
  const add = () => {
    const classes = draft.split(/\s+/).filter(Boolean);
    if (!classes.length) return;
    const bad = classes.find((c) => !CLASS_RE.test(c));
    if (bad) return useEditor.getState().notify(`Invalid class: ${bad}`, "error");
    const parsed = parseClassList(classes, project.breakpoints, themeOf(project));
    useEditor.getState().commit("Add classes", (_p, pg) => {
      const n = pg.nodes[node.id]!;
      for (const [k, v] of Object.entries(parsed.style)) setStyle(pg, node.id, { kind: "base" }, k as never, v);
      for (const [k, v] of Object.entries(parsed.hover)) setStyle(pg, node.id, { kind: "hover" }, k as never, v);
      for (const [bp, st] of Object.entries(parsed.responsive)) for (const [k, v] of Object.entries(st)) setStyle(pg, node.id, { kind: "breakpoint", id: bp }, k as never, v);
      if (parsed.animation) n.animation = parsed.animation;
      for (const c of parsed.extraClasses) if (!n.extraClasses.includes(c)) n.extraClasses.push(c);
    });
    setDraft("");
  };
  return (
    <Section title="Classes" defaultOpen={node.extraClasses.length > 0}>
      <p className="text-2xs leading-relaxed text-muted">Type Tailwind classes: supported ones become visual properties, others are preserved in the code.</p>
      <div className="flex gap-1">
        <TextInput value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") add(); }} placeholder="e.g. backdrop-blur-sm" className="font-mono" aria-label="Add classes" />
        <Button size="sm" variant="subtle" onClick={add}>Add</Button>
      </div>
      <div className="flex flex-wrap gap-1">
        {node.extraClasses.map((c) => (
          <span key={c} className="flex items-center gap-1 rounded bg-panel-3 py-0.5 pl-1.5 pr-0.5 font-mono text-2xs text-fg-2">
            {c}
            <button type="button" aria-label={`Remove ${c}`} className="rounded p-0.5 hover:bg-line-strong"
              onClick={() => useEditor.getState().commit("Remove class", (_p, pg) => { const n = pg.nodes[node.id]!; n.extraClasses = n.extraClasses.filter((x) => x !== c); })}>
              <X className="size-2.5" />
            </button>
          </span>
        ))}
      </div>
    </Section>
  );
}

function EmptyState() {
  const shortcuts: [string, string][] = [
    ["Select parent", "Esc"], ["Multi-select", "⇧ Click"], ["Edit text", "Double-click"], ["Duplicate", "⌘ D"],
    ["Group", "⌘ G"], ["Copy / Paste", "⌘ C / ⌘ V"], ["Delete", "⌫"], ["Undo / Redo", "⌘ Z / ⇧⌘ Z"],
    ["Pan", "Space + drag"], ["Zoom", "⌘ + scroll"], ["Fit", "⇧ 1"],
  ];
  return (
    <div className="flex h-full flex-col gap-4 p-4 text-2xs text-muted">
      <div className="flex flex-col items-center gap-2 py-6 text-center">
        <ImageIcon className="size-6 text-line-strong" />
        <p className="text-xs text-fg-2">No element selected</p>
        <p>Click an element in the canvas or the layers panel to edit its properties.</p>
      </div>
      <div className="rounded-lg border border-line p-3">
        <p className="mb-2 font-semibold uppercase tracking-wider text-fg-2">Shortcuts</p>
        {shortcuts.map(([a, b]) => (
          <div key={a} className="flex justify-between py-0.5"><span>{a}</span><kbd className="font-mono text-fg-2">{b}</kbd></div>
        ))}
      </div>
    </div>
  );
}
