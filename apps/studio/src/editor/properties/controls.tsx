"use client";
import * as Popover from "@radix-ui/react-popover";
import { TW_THEME, resolveColor, setStyle, type StyleKey } from "@studioflow/core";
import { ChevronDown, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { CommitInput, Row, Segmented, Select } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { styleTargetOf, themeOf, useEditor } from "../store";
import { normalizeFor, useStyleField } from "./useStyle";

export function Section({ title, children, defaultOpen = true, actions }: { title: string; children: ReactNode; defaultOpen?: boolean; actions?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-line">
      <div className="flex h-10 items-center px-4">
        <button type="button" onClick={() => setOpen(!open)} className="flex flex-1 items-center gap-1.5 text-left text-xs font-semibold text-fg hover:text-accent" aria-expanded={open}>
          {title}
          <ChevronDown className={cn("size-3 text-muted transition-transform", !open && "-rotate-90")} />
        </button>
        {actions}
      </div>
      {open && <div className="flex flex-col gap-2 px-4 pb-4">{children}</div>}
    </section>
  );
}

/** Boxed input with its short label inside (Figma-style "W 320"). */
export function StyleBox({ k, label, title, list, wide }: { k: StyleKey; label: ReactNode; title: string; list?: string; wide?: boolean }) {
  const f = useStyleField(k);
  return (
    <div title={title} className={cn("min-w-0", wide && "col-span-2")}>
      <CommitInput
        value={f.value}
        placeholder={f.inherited ?? "auto"}
        onCommit={f.set}
        list={list}
        prefix={<span className={cn("font-medium", f.indicator === "set" ? "text-accent" : "text-muted")}>{label}</span>}
        ariaLabel={title}
        normalize={normalizeFor(k)}
        className="[&_input]:pl-7"
      />
    </div>
  );
}

/** Set several style keys at once on the selection, at the current target. */
export function setStyles(label: string, patch: Partial<Record<StyleKey, string | undefined>>) {
  const s = useEditor.getState();
  const target = styleTargetOf(s);
  const ids = s.selection;
  s.commit(label, (_p, pg) => ids.forEach((id) => Object.entries(patch).forEach(([k, v]) => setStyle(pg, id, target, k as StyleKey, v))));
}

export function StyleInput({ k, label, list, prefix, compact }: { k: StyleKey; label?: string; list?: string; prefix?: ReactNode; compact?: boolean }) {
  const f = useStyleField(k);
  const input = (
    <CommitInput
      value={f.value}
      placeholder={f.inherited ?? "auto"}
      onCommit={f.set}
      list={list}
      prefix={prefix}
      ariaLabel={label ?? k}
      normalize={normalizeFor(k)}
      className="flex-1"
    />
  );
  if (compact || !label) return input;
  return <Row label={label} indicator={f.indicator} onReset={() => f.set(undefined)}>{input}</Row>;
}

export function StyleSelect({ k, label, options }: { k: StyleKey; label: string; options: { value: string; label: string }[] }) {
  const f = useStyleField(k);
  return (
    <Row label={label} indicator={f.indicator} onReset={() => f.set(undefined)}>
      <Select aria-label={label} value={f.value ?? ""} onChange={(e) => f.set(e.target.value || undefined)}>
        <option value="">{f.inherited ? `${options.find((o) => o.value === f.inherited)?.label ?? f.inherited} (inherited)` : "—"}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        {f.value && !options.some((o) => o.value === f.value) && <option value={f.value}>{f.value}</option>}
      </Select>
    </Row>
  );
}

export function StyleSegmented({ k, label, options }: { k: StyleKey; label: string; options: { value: string; label: ReactNode; title: string }[] }) {
  const f = useStyleField(k);
  return (
    <Row label={label} indicator={f.indicator} onReset={() => f.set(undefined)}>
      <Segmented
        className="flex-1"
        value={(f.value ?? f.inherited) as string}
        options={options}
        onChange={(v) => f.set(v === f.value ? undefined : v)}
      />
    </Row>
  );
}

const PALETTE_HUES = ["slate", "zinc", "red", "orange", "amber", "yellow", "lime", "green", "emerald", "teal", "cyan", "sky", "blue", "indigo", "violet", "purple", "fuchsia", "pink", "rose"];
const SHADES = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"];

export function ColorField({ k, label }: { k: StyleKey; label: string }) {
  const f = useStyleField(k);
  const project = useEditor((s) => s.project);
  if (!project) return null;
  const theme = themeOf(project);
  const shown = f.value ?? f.inherited;
  const css = shown ? resolveColor(shown, theme) : undefined;
  return (
    <Row label={label} indicator={f.indicator} onReset={() => f.set(undefined)}>
      <Popover.Root>
        <Popover.Trigger asChild>
          <button
            type="button"
            aria-label={`Couleur ${label}`}
            className="relative size-7 shrink-0 overflow-hidden rounded-md border border-line-strong"
            style={{ background: css ?? "repeating-conic-gradient(#e5e7eb 0 25%, #ffffff 0 50%) 50%/8px 8px" }}
          />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content side="left" sideOffset={8} className="sf-pop z-50 w-64 rounded-xl border border-line bg-panel p-3 shadow-2xl">
            <ColorPicker value={f.value} onPick={f.set} tokens={project.tokens.colors} />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <CommitInput value={f.value} placeholder={f.inherited ?? "aucune"} onCommit={f.set} ariaLabel={label} className="flex-1" list="sf-colors" />
    </Row>
  );
}

function ColorPicker({ value, onPick, tokens }: { value?: string; onPick: (v: string | undefined) => void; tokens: Record<string, string> }) {
  const hex = value && /^#[0-9a-f]{6}$/i.test(value) ? value : "#2563eb";
  return (
    <div className="flex flex-col gap-3">
      {Object.keys(tokens).length > 0 && (
        <div>
          <p className="mb-1.5 text-2xs font-medium text-muted">Couleurs du projet</p>
          <div className="flex flex-wrap gap-1">
            {Object.entries(tokens).map(([name, v]) => (
              <button key={name} type="button" title={name} onClick={() => onPick(name)}
                className={cn("flex items-center gap-1 rounded border border-line px-1.5 py-0.5 text-2xs hover:border-muted", value === name && "border-accent")}>
                <span className="size-2.5 rounded-sm" style={{ background: v }} />{name}
              </button>
            ))}
          </div>
        </div>
      )}
      <div>
        <p className="mb-1.5 text-2xs font-medium text-muted">Palette Tailwind</p>
        <div className="flex gap-1">
          {["white", "black", "transparent"].map((c) => (
            <button key={c} type="button" title={c} onClick={() => onPick(c)} className="size-4 rounded-sm border border-line-strong"
              style={{ background: c === "transparent" ? "repeating-conic-gradient(#e5e7eb 0 25%, #ffffff 0 50%) 50%/6px 6px" : c }} />
          ))}
        </div>
        <div className="mt-1 grid grid-cols-11 gap-0.5">
          {PALETTE_HUES.flatMap((h) =>
            SHADES.map((sh) => {
              const name = `${h}-${sh}`;
              return (
                <button key={name} type="button" title={name} aria-label={name} onClick={() => onPick(name)}
                  className={cn("aspect-square rounded-[2px] hover:scale-125 hover:ring-1 hover:ring-fg", value === name && "ring-1 ring-fg")}
                  style={{ background: (TW_THEME.colors as Record<string, string>)[name] }} />
              );
            }),
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <input type="color" value={hex} onChange={(e) => onPick(e.target.value)} className="h-6 w-10 cursor-pointer rounded border-0 bg-transparent" aria-label="Couleur personnalisée" />
        <span className="text-2xs text-muted">Personnalisée</span>
        {value && (
          <button type="button" onClick={() => onPick(undefined)} className="ml-auto flex items-center gap-1 text-2xs text-muted hover:text-fg">
            <X className="size-3" /> Effacer
          </button>
        )}
      </div>
    </div>
  );
}

/** Margin (outer) and padding (inner) box editor. */
export function BoxModel() {
  const side = (box: "margin" | "padding", s: "Top" | "Right" | "Bottom" | "Left") => `${box}${s}` as StyleKey;
  const cell = (k: StyleKey) => <BoxInput k={k} />;
  return (
    <div className="relative rounded-lg border border-dashed border-line-strong bg-panel-2 p-1.5 text-2xs">
      <span className="absolute left-1.5 top-0.5 text-[9px] uppercase tracking-wider text-muted">Marge</span>
      <div className="flex justify-center">{cell(side("margin", "Top"))}</div>
      <div className="flex items-center gap-1">
        {cell(side("margin", "Left"))}
        <div className="relative flex-1 rounded-md border border-accent/30 bg-accent-soft p-1">
          <span className="absolute left-1.5 top-0.5 text-[9px] uppercase tracking-wider text-accent">Retrait</span>
          <div className="flex justify-center">{cell(side("padding", "Top"))}</div>
          <div className="flex items-center justify-between gap-1">
            {cell(side("padding", "Left"))}
            <div className="h-5 flex-1 rounded-sm border border-line bg-panel" />
            {cell(side("padding", "Right"))}
          </div>
          <div className="flex justify-center">{cell(side("padding", "Bottom"))}</div>
        </div>
        {cell(side("margin", "Right"))}
      </div>
      <div className="flex justify-center">{cell(side("margin", "Bottom"))}</div>
    </div>
  );
}

function BoxInput({ k }: { k: StyleKey }) {
  const f = useStyleField(k);
  return (
    <div className="w-11">
      <CommitInput
        value={f.value}
        placeholder={(f.inherited ?? "0").replace(/px$/, "")}
        onCommit={f.set}
        normalize={normalizeFor(k)}
        ariaLabel={k}
        className={cn("[&_input]:h-6 [&_input]:px-0.5 [&_input]:text-center", f.indicator === "set" && "[&_input]:font-medium [&_input]:text-accent")}
      />
    </div>
  );
}

/** Datalists shared by all inputs of the panel (tokens + common values). */
export function PanelDatalists() {
  const project = useEditor((s) => s.project);
  const opts = (id: string, values: string[]) => (
    <datalist id={id}>{values.map((v) => <option key={v} value={v} />)}</datalist>
  );
  const container = Object.keys(TW_THEME.container);
  return (
    <>
      {opts("sf-size", ["auto", "full", "screen", "fit", "min", "max", "1/2", "1/3", "2/3", "1/4", "3/4", ...container, "prose"])}
      {opts("sf-spacing", ["0px", "4px", "8px", "12px", "16px", "24px", "32px", "48px", "64px", "96px", "auto"])}
      {opts("sf-font-size", Object.keys(TW_THEME.fontSize))}
      {opts("sf-radius", ["none", ...Object.keys(TW_THEME.radius), "full"])}
      {opts("sf-shadow", ["none", ...Object.keys(TW_THEME.shadow)])}
      {opts("sf-leading", ["none", ...Object.keys(TW_THEME.leading)])}
      {opts("sf-tracking", Object.keys(TW_THEME.tracking))}
      {opts("sf-colors", [...Object.keys(project?.tokens.colors ?? {}), "white", "black", "transparent", ...PALETTE_HUES.flatMap((h) => SHADES.map((s) => `${h}-${s}`))])}
      {opts("sf-fonts", ["sans", "serif", "mono", ...Object.keys(project?.tokens.fonts ?? {})])}
    </>
  );
}
