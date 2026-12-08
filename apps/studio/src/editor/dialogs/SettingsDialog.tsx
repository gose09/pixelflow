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
    if (!TOKEN_NAME_RE.test(name)) return notify("Noms de tokens : minuscules, chiffres et tirets", "error");
    if (!zStyleValue.safeParse(value).success) return notify("Valeur invalide", "error");
    commit("Add token", (p) => { p.tokens[kind][name] = value; });
    if (kind === "colors") { setTokenName(""); setTokenValue("#"); } else { setFontName(""); setFontValue(""); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Réglages du projet" className="w-[min(640px,calc(100vw-32px))]">
      <div className="flex flex-col gap-6">
        <section>
          <h3 className="mb-1 text-xs font-semibold">Général</h3>
          <div className="grid grid-cols-[120px_1fr] items-center gap-2">
            <span className="text-2xs text-muted">Nom du projet</span>
            <CommitInput value={project.name} ariaLabel="Nom du projet" onCommit={(v) => v && commit("Rename project", (p) => { p.name = v.slice(0, 120); })} />
            <span className="text-2xs text-muted">Langue (lang)</span>
            <CommitInput value={project.settings.lang} ariaLabel="Langue" validate={(v) => (/^[a-z]{2}(-[A-Z]{2})?$/.test(v) ? undefined : "ex. fr ou en-US")}
              onCommit={(v) => v && commit("Language", (p) => { p.settings.lang = v; })} />
          </div>
          <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-lg border border-line p-3">
            <input type="checkbox" className="mt-0.5 accent-[var(--color-accent)]" checked={!!project.settings.library} data-testid="library-toggle"
              onChange={(e) => { const on = e.target.checked; commit("Library", (p) => { if (on) p.settings.library = true; else delete p.settings.library; }); }} />
            <span>
              <span className="block text-xs font-medium">Partager ce projet comme bibliothèque</span>
              <span className="block text-2xs leading-relaxed text-muted">
                Ses composants liés (avec leurs variantes) deviennent utilisables dans tous les autres projets, rubrique « Ajouter ».
                Quand tu les modifies ici, les projets qui les utilisent proposent « Mettre à jour ».
              </span>
            </span>
          </label>
        </section>

        <section>
          <h3 className="mb-1 text-xs font-semibold">Tailles d'écran (breakpoints)</h3>
          <p className="mb-2 text-2xs text-muted">Desktop d'abord : les styles de base s'appliquent partout, chaque taille les surcharge en dessous de sa largeur (variantes Tailwind <code>max-*</code>).</p>
          <div className="grid gap-1">
            <div className="grid grid-cols-[1fr_90px_90px_110px_28px] gap-2 px-1 text-[10px] uppercase tracking-wider text-muted">
              <span>Nom</span><span>Sous (px)</span><span>Aperçu (px)</span><span>Variante</span><span />
            </div>
            {project.breakpoints.map((bp) => (
              <div key={bp.id} className="grid grid-cols-[1fr_90px_90px_110px_28px] items-center gap-2">
                <CommitInput value={bp.label} ariaLabel="Nom de la taille" onCommit={(v) => v && commit("Breakpoint", (p) => { p.breakpoints.find((b) => b.id === bp.id)!.label = v.slice(0, 40); })} />
                <CommitInput value={String(bp.below)} ariaLabel="Largeur maximale" validate={(v) => (/^\d+$/.test(v) && +v >= 200 && +v <= 4000 ? undefined : "200–4000")}
                  onCommit={(v) => v && commit("Breakpoint", (p) => { p.breakpoints.find((b) => b.id === bp.id)!.below = Number(v); })} />
                <CommitInput value={String(bp.previewWidth)} ariaLabel="Largeur d'aperçu" validate={(v) => (/^\d+$/.test(v) && +v >= 200 && +v <= 4000 ? undefined : "200–4000")}
                  onCommit={(v) => v && commit("Breakpoint", (p) => { p.breakpoints.find((b) => b.id === bp.id)!.previewWidth = Number(v); })} />
                <code className="text-2xs text-accent-2">{breakpointVariant(bp)}:</code>
                <Button size="icon-sm" aria-label={`Supprimer ${bp.label}`} onClick={() => {
                  if (!window.confirm(`Supprimer la taille « ${bp.label} » ? Ses surcharges de style seront supprimées.`)) return;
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
            p.breakpoints.push({ id: newId("bp_"), label: `Perso ${below}`, below, previewWidth: below - 20 });
          })}><Plus className="size-3" /> Taille personnalisée</Button>
        </section>

        <section>
          <h3 className="mb-1 text-xs font-semibold">Couleurs (tokens)</h3>
          <p className="mb-2 text-2xs text-muted">Exportées en variables <code>@theme</code> : un token <code>primary</code> devient <code>bg-primary</code>, <code>text-primary</code>…</p>
          <div className="grid gap-1">
            {Object.entries(project.tokens.colors).map(([name, value]) => (
              <div key={name} className="grid grid-cols-[24px_140px_1fr_28px] items-center gap-2">
                <input type="color" aria-label={`Couleur ${name}`} value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#000000"} className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent"
                  onChange={(e) => commit("Token", (p) => { p.tokens.colors[name] = e.target.value; }, { coalesce: `token:${name}` })} />
                <code className="text-2xs">{name}</code>
                <CommitInput value={value} ariaLabel={`Valeur ${name}`} onCommit={(v) => v && zStyleValue.safeParse(v).success && commit("Token", (p) => { p.tokens.colors[name] = v; })} />
                <Button size="icon-sm" aria-label={`Supprimer ${name}`} onClick={() => commit("Delete token", (p) => { delete p.tokens.colors[name]; })}><Trash2 className="size-3" /></Button>
              </div>
            ))}
            <div className="mt-1 grid grid-cols-[24px_140px_1fr_28px] items-center gap-2">
              <span />
              <TextInput placeholder="nom (ex. accent)" value={tokenName} onChange={(e) => setTokenName(e.target.value)} aria-label="Nom du nouveau token" />
              <TextInput placeholder="#ff6b00 ou oklch(…)" value={tokenValue} onChange={(e) => setTokenValue(e.target.value)} aria-label="Valeur du nouveau token" />
              <Button size="icon-sm" variant="subtle" aria-label="Ajouter une couleur" onClick={() => addToken("colors", tokenName, tokenValue)}><Plus className="size-3" /></Button>
            </div>
          </div>
        </section>

        <section>
          <h3 className="mb-1 text-xs font-semibold">Polices (tokens)</h3>
          <p className="mb-2 text-2xs text-muted">Familles utilisables via <code>font-&lt;nom&gt;</code>. Les polices importées sont déclarées avec <code>@font-face</code>, le nom du fichier servant de famille.</p>
          <div className="grid gap-1">
            {Object.entries(project.tokens.fonts).map(([name, value]) => (
              <div key={name} className="grid grid-cols-[140px_1fr_28px] items-center gap-2">
                <code className="text-2xs">{name}</code>
                <span className="truncate text-2xs text-fg-2" style={{ fontFamily: value }}>{value}</span>
                <Button size="icon-sm" aria-label={`Supprimer ${name}`} onClick={() => commit("Delete font token", (p) => { delete p.tokens.fonts[name]; })}><Trash2 className="size-3" /></Button>
              </div>
            ))}
            <div className="grid grid-cols-[140px_1fr_28px] items-center gap-2">
              <TextInput placeholder="nom (ex. display)" value={fontName} onChange={(e) => setFontName(e.target.value)} aria-label="Nom de la nouvelle police" />
              <TextInput placeholder="'Satoshi', ui-sans-serif, sans-serif" value={fontValue} onChange={(e) => setFontValue(e.target.value)} aria-label="Valeur de la nouvelle police" />
              <Button size="icon-sm" variant="subtle" aria-label="Ajouter une police" onClick={() => addToken("fonts", fontName, fontValue)}><Plus className="size-3" /></Button>
            </div>
          </div>
        </section>
      </div>
    </Dialog>
  );
}
