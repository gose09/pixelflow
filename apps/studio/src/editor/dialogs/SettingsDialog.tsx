"use client";
import { TOKEN_NAME_RE, breakpointVariant, newId, zStyleValue } from "@studioflow/core";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { CommitInput, TextInput } from "@/components/ui/field";
import { useEditor } from "../store";

export function SettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const project = useEditor((s) => s.project);
  const [tokenName, setTokenName] = useState("");
  const [tokenValue, setTokenValue] = useState("#");
  const [fontName, setFontName] = useState("");
  const [fontValue, setFontValue] = useState("");
  if (!project) return null;
  const commit = useEditor.getState().commit;
  const notify = useEditor.getState().notify;

  const addToken = (kind: "colors" | "fonts", name: string, value: string) => {
    if (!TOKEN_NAME_RE.test(name)) return notify("Token names: lowercase letters, digits and dashes", "error");
    if (!zStyleValue.safeParse(value).success) return notify("Invalid value", "error");
    commit("Add token", (p) => { p.tokens[kind][name] = value; });
    if (kind === "colors") { setTokenName(""); setTokenValue("#"); } else { setFontName(""); setFontValue(""); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Project settings" className="w-[min(640px,calc(100vw-32px))]">
      <div className="flex flex-col gap-6">
        <section>
          <h3 className="mb-1 text-xs font-semibold">General</h3>
          <div className="grid grid-cols-[120px_1fr] items-center gap-2">
            <span className="text-2xs text-muted">Project name</span>
            <CommitInput value={project.name} ariaLabel="Project name" onCommit={(v) => v && commit("Rename project", (p) => { p.name = v.slice(0, 120); })} />
            <span className="text-2xs text-muted">Language (lang)</span>
            <CommitInput value={project.settings.lang} ariaLabel="Language" validate={(v) => (/^[a-z]{2}(-[A-Z]{2})?$/.test(v) ? undefined : "e.g. fr or en-US")}
              onCommit={(v) => v && commit("Language", (p) => { p.settings.lang = v; })} />
          </div>
        </section>

        <section>
          <h3 className="mb-1 text-xs font-semibold">Breakpoints</h3>
          <p className="mb-2 text-2xs text-muted">Desktop-first: base styles apply everywhere, each breakpoint overrides below its width (Tailwind <code>max-*</code> variants).</p>
          <div className="grid gap-1">
            <div className="grid grid-cols-[1fr_90px_90px_110px_28px] gap-2 px-1 text-[10px] uppercase tracking-wider text-muted">
              <span>Label</span><span>Below (px)</span><span>Preview (px)</span><span>Variant</span><span />
            </div>
            {project.breakpoints.map((bp) => (
              <div key={bp.id} className="grid grid-cols-[1fr_90px_90px_110px_28px] items-center gap-2">
                <CommitInput value={bp.label} ariaLabel="Breakpoint label" onCommit={(v) => v && commit("Breakpoint", (p) => { p.breakpoints.find((b) => b.id === bp.id)!.label = v.slice(0, 40); })} />
                <CommitInput value={String(bp.below)} ariaLabel="Below width" validate={(v) => (/^\d+$/.test(v) && +v >= 200 && +v <= 4000 ? undefined : "200–4000")}
                  onCommit={(v) => v && commit("Breakpoint", (p) => { p.breakpoints.find((b) => b.id === bp.id)!.below = Number(v); })} />
                <CommitInput value={String(bp.previewWidth)} ariaLabel="Preview width" validate={(v) => (/^\d+$/.test(v) && +v >= 200 && +v <= 4000 ? undefined : "200–4000")}
                  onCommit={(v) => v && commit("Breakpoint", (p) => { p.breakpoints.find((b) => b.id === bp.id)!.previewWidth = Number(v); })} />
                <code className="text-2xs text-accent-2">{breakpointVariant(bp)}:</code>
                <Button size="icon-sm" aria-label={`Delete ${bp.label}`} onClick={() => {
                  if (!window.confirm(`Delete breakpoint "${bp.label}"? Its style overrides will be removed.`)) return;
                  commit("Delete breakpoint", (p) => {
                    p.breakpoints = p.breakpoints.filter((b) => b.id !== bp.id);
                    for (const pg of p.pages) for (const n of Object.values(pg.nodes)) delete n.responsive[bp.id];
                    for (const c of p.components) for (const n of Object.values(c.nodes)) delete n.responsive[bp.id];
                  });
                  if (useEditor.getState().viewportId === bp.id) useEditor.getState().setViewport("desktop");
                }}><Trash2 className="size-3" /></Button>
              </div>
            ))}
          </div>
          <Button size="sm" variant="subtle" className="mt-2" disabled={project.breakpoints.length >= 8} onClick={() => commit("Add breakpoint", (p) => {
            const below = 900;
            p.breakpoints.push({ id: newId("bp_"), label: `Custom ${below}`, below, previewWidth: below - 20 });
          })}><Plus className="size-3" /> Custom breakpoint</Button>
        </section>

        <section>
          <h3 className="mb-1 text-xs font-semibold">Color tokens</h3>
          <p className="mb-2 text-2xs text-muted">Exported as <code>@theme</code> variables: a token <code>primary</code> becomes <code>bg-primary</code>, <code>text-primary</code>…</p>
          <div className="grid gap-1">
            {Object.entries(project.tokens.colors).map(([name, value]) => (
              <div key={name} className="grid grid-cols-[24px_140px_1fr_28px] items-center gap-2">
                <input type="color" aria-label={`${name} color`} value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#000000"} className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent"
                  onChange={(e) => commit("Token", (p) => { p.tokens.colors[name] = e.target.value; }, { coalesce: `token:${name}` })} />
                <code className="text-2xs">{name}</code>
                <CommitInput value={value} ariaLabel={`${name} value`} onCommit={(v) => v && zStyleValue.safeParse(v).success && commit("Token", (p) => { p.tokens.colors[name] = v; })} />
                <Button size="icon-sm" aria-label={`Delete ${name}`} onClick={() => commit("Delete token", (p) => { delete p.tokens.colors[name]; })}><Trash2 className="size-3" /></Button>
              </div>
            ))}
            <div className="mt-1 grid grid-cols-[24px_140px_1fr_28px] items-center gap-2">
              <span />
              <TextInput placeholder="name (e.g. accent)" value={tokenName} onChange={(e) => setTokenName(e.target.value)} aria-label="New token name" />
              <TextInput placeholder="#ff6b00 or oklch(…)" value={tokenValue} onChange={(e) => setTokenValue(e.target.value)} aria-label="New token value" />
              <Button size="icon-sm" variant="subtle" aria-label="Add color token" onClick={() => addToken("colors", tokenName, tokenValue)}><Plus className="size-3" /></Button>
            </div>
          </div>
        </section>

        <section>
          <h3 className="mb-1 text-xs font-semibold">Font tokens</h3>
          <p className="mb-2 text-2xs text-muted">Font stacks usable as <code>font-&lt;name&gt;</code>. Uploaded font files are declared with <code>@font-face</code> using the asset name as family.</p>
          <div className="grid gap-1">
            {Object.entries(project.tokens.fonts).map(([name, value]) => (
              <div key={name} className="grid grid-cols-[140px_1fr_28px] items-center gap-2">
                <code className="text-2xs">{name}</code>
                <span className="truncate text-2xs text-fg-2" style={{ fontFamily: value }}>{value}</span>
                <Button size="icon-sm" aria-label={`Delete ${name}`} onClick={() => commit("Delete font token", (p) => { delete p.tokens.fonts[name]; })}><Trash2 className="size-3" /></Button>
              </div>
            ))}
            <div className="grid grid-cols-[140px_1fr_28px] items-center gap-2">
              <TextInput placeholder="name (e.g. display)" value={fontName} onChange={(e) => setFontName(e.target.value)} aria-label="New font token name" />
              <TextInput placeholder="'Satoshi', ui-sans-serif, sans-serif" value={fontValue} onChange={(e) => setFontValue(e.target.value)} aria-label="New font token value" />
              <Button size="icon-sm" variant="subtle" aria-label="Add font token" onClick={() => addToken("fonts", fontName, fontValue)}><Plus className="size-3" /></Button>
            </div>
          </div>
        </section>
      </div>
    </Dialog>
  );
}
