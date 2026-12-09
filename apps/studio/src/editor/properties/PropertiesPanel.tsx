"use client";
import {
  ANIMATION_DIRECTIONS, ANIMATION_EASINGS, BUILTIN_ANIMATIONS, CATEGORY_LABELS, CLASS_RE, CLICK_ACTIONS, CLICK_ACTION_LABELS, ICON_NAMES, TW_THEME,
  SCENE_SHAPES, SCENE_SHAPE_LABELS, SCENE_SPEEDS, isSceneShape,
  addAnimationDef, clickTargetNode, ensureElementId, isClickAction, parseClassList, type ClickAction,
  countInstances, renameNode, setAnimation, setProp, setStyle, setTag, staggerChildren, type Animation, type SFNode,
} from "@studioflow/core";
import {
  ALargeSmall, AlignCenter, Component, Trash2, Unlink, AlignJustify, AlignLeft, AlignRight, ArrowDown, ArrowRight, BetweenHorizontalStart, ChevronRight, Columns3, Eye,
  ListOrdered, Minus, MousePointer2, Play, Plus, Radius, Ratio, Rows3, SlidersHorizontal, Space, Sparkles, Square, Type, X, Zap,
} from "lucide-react";
import { playNode, playPage } from "../animation/play";
import { chooseVariant, deleteVariant, detach, newVariant, renameVariantOf, selectedInstance } from "../actions";
import { TYPE_LABELS } from "../left/LayersPanel";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { CommitInput, Row, Segmented, Select, TextInput } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { SubmissionsDialog } from "@/components/forms/SubmissionsDialog";
import { useAuth } from "@/lib/auth-client";
import { currentPage, styleTargetOf, themeOf, useEditor } from "../store";
import { BoxModel, ColorField, PanelDatalists, Section, StyleBox, StyleInput, StyleSegmented, StyleSelect, setStyles } from "./controls";
import { useStyleField } from "./useStyle";

const TEXTUAL = new Set<SFNode["type"]>(["heading", "text", "button", "link", "label", "container", "form", "input", "textarea"]);

export function PropertiesPanel({ section = "design" }: { section?: "design" | "interactions" }) {
  const page = useEditor((s) => currentPage(s));
  const selection = useEditor((s) => s.selection);
  const nodes = selection.map((id) => page?.nodes[id]).filter((n): n is SFNode => !!n);
  const node = nodes[0];

  if (!page || !node) return <EmptyState section={section} />;
  const disabled = !!page.codeOverride;
  const positioned = nodes.some((n) => n.style.position && n.style.position !== "static");

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", disabled && "pointer-events-none opacity-50")} data-testid="properties">
      <PanelDatalists />
      <Header nodes={nodes} />
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        {section === "design" ? (
          <>
            {nodes.length === 1 && <ComponentSection />}
            {nodes.length === 1 && <ContentSection node={node} />}
            {nodes.length === 1 && isSceneShape(node.props.sceneShape) && <SceneSection node={node} />}
            {nodes.length === 1 && node.type === "form" && <FormSection node={node} />}
            <Section title="Taille">
              <div className="grid grid-cols-2 gap-2">
                <StyleBox k="width" label="L" title="Largeur" list="sf-size" />
                <StyleBox k="height" label="H" title="Hauteur" list="sf-size" />
                <StyleBox k="borderRadius" label={<Radius className="size-3" />} title="Arrondi" list="sf-radius" />
                <StyleBox k="aspectRatio" label={<Ratio className="size-3" />} title="Ratio (ex. 16/9)" />
              </div>
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-1 text-2xs text-muted hover:text-fg">
                  <ChevronRight className="size-3 transition-transform group-open:rotate-90" /> Minimum et maximum
                </summary>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <StyleBox k="minWidth" label="L↓" title="Largeur minimale" list="sf-size" />
                  <StyleBox k="maxWidth" label="L↑" title="Largeur maximale" list="sf-size" />
                  <StyleBox k="minHeight" label="H↓" title="Hauteur minimale" list="sf-size" />
                  <StyleBox k="maxHeight" label="H↑" title="Hauteur maximale" list="sf-size" />
                </div>
              </details>
              {(node.type === "image" || node.type === "video") && (
                <StyleSelect k="objectFit" label="Cadrage" options={[["cover", "Couvrir"], ["contain", "Contenir"], ["fill", "Étirer"], ["none", "Taille réelle"], ["scale-down", "Réduire"]].map(([value, label]) => ({ value: value!, label: label! }))} />
              )}
            </Section>
            <AutoLayoutSection />
            <Section title="Espacement">
              <BoxModel />
            </Section>
            {TEXTUAL.has(node.type) && <TypographySection />}
            <Section title="Remplissage">
              <ColorField k="backgroundColor" label="Fond" />
              <StyleSelect k="gradientDirection" label="Dégradé" options={[
                ["to-r", "→ Droite"], ["to-l", "← Gauche"], ["to-b", "↓ Bas"], ["to-t", "↑ Haut"], ["to-br", "↘ Bas droite"], ["to-bl", "↙ Bas gauche"], ["to-tr", "↗ Haut droite"], ["to-tl", "↖ Haut gauche"],
              ].map(([value, label]) => ({ value: value!, label: label! }))} />
              {nodes.some((n) => n.style.gradientDirection) && (
                <>
                  <ColorField k="gradientFrom" label="De" />
                  <ColorField k="gradientTo" label="À" />
                </>
              )}
              <StyleInput k="opacity" label="Opacité %" />
            </Section>
            <Section title="Bordure et ombre" defaultOpen={nodes.some((n) => !!(n.style.borderWidth || n.style.boxShadow))}>
              <div className="grid grid-cols-2 gap-2">
                <StyleBox k="borderWidth" label="É" title="Épaisseur de la bordure" wide />
                <StyleBox k="borderTopWidth" label="↑" title="Bordure haute" />
                <StyleBox k="borderBottomWidth" label="↓" title="Bordure basse" />
              </div>
              <StyleSelect k="borderStyle" label="Style" options={[["solid", "Pleine"], ["dashed", "Tirets"], ["dotted", "Pointillés"], ["double", "Double"], ["none", "Aucune"]].map(([value, label]) => ({ value: value!, label: label! }))} />
              <ColorField k="borderColor" label="Couleur" />
              <StyleInput k="boxShadow" label="Ombre" list="sf-shadow" />
            </Section>
            <Section title="Position" defaultOpen={positioned}>
              <StyleSelect k="position" label="Position" options={[["static", "Normale"], ["relative", "Relative"], ["absolute", "Absolue"], ["fixed", "Fixe"], ["sticky", "Collante"]].map(([value, label]) => ({ value: value!, label: label! }))} />
              <PositionInsets />
              <div className="grid grid-cols-2 gap-2">
                <StyleBox k="zIndex" label="Z" title="Z-index (superposition)" />
                <StyleBox k="order" label="#" title="Ordre d'affichage" />
              </div>
              <StyleSelect k="overflow" label="Débord." options={[["visible", "Visible"], ["hidden", "Masqué"], ["auto", "Auto"], ["scroll", "Défilement"], ["clip", "Rogné"]].map(([value, label]) => ({ value: value!, label: label! }))} />
              <StyleSelect k="flex" label="Flex enfant" options={[{ value: "1", label: "Remplir (flex-1)" }, { value: "auto", label: "Auto" }, { value: "none", label: "Fixe" }, { value: "initial", label: "Initial" }]} />
              <StyleInput k="gridColumn" label="Span col." />
            </Section>
            {nodes.length === 1 && <ClassesSection node={node} />}
          </>
        ) : (
          <>
            {nodes.length === 1 && <ClickSection node={node} />}
            {nodes.length === 1 ? <AnimationSection node={node} /> : <p className="p-4 text-2xs text-muted">Sélectionnez un seul élément pour régler son animation.</p>}
            <Section title="Survol et transitions">
              <p className="text-2xs leading-relaxed text-muted">
                Pour changer l'apparence au survol, passez en état <b className="text-fg-2">Survol</b> en haut du panneau puis modifiez les styles dans l'onglet Design.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <StyleBox k="scale" label="%" title="Échelle (%)" />
                <StyleBox k="translateY" label="Y" title="Décalage vertical" />
              </div>
              <StyleSelect k="transition" label="Transition" options={[["default", "Standard"], ["all", "Tout"], ["colors", "Couleurs"], ["opacity", "Opacité"], ["shadow", "Ombre"], ["transform", "Transformations"], ["none", "Aucune"]].map(([value, label]) => ({ value: value!, label: label! }))} />
              <div className="grid grid-cols-2 gap-2">
                <StyleBox k="duration" label="ms" title="Durée de la transition (ms)" />
                <StyleSelect k="ease" label="Courbe" options={[["linear", "Linéaire"], ["in", "Accélération"], ["out", "Décélération"], ["in-out", "Accél. + décél."]].map(([value, label]) => ({ value: value!, label: label! }))} />
              </div>
              <StyleSelect k="cursor" label="Curseur" options={[["pointer", "Main"], ["default", "Flèche"], ["text", "Texte"], ["move", "Déplacer"], ["grab", "Saisir"], ["not-allowed", "Interdit"]].map(([value, label]) => ({ value: value!, label: label! }))} />
            </Section>
            <div className="p-4">
              <Button variant="outline" className="w-full" onClick={() => useEditor.getState().set("leftTab", "animations")}>
                <Zap className="size-3.5" /> Bibliothèque et timelines d'animation
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Figma-like "auto layout": flex/grid with direction, a 3×3 alignment pad and gap. */
function AutoLayoutSection() {
  const d = useStyleField("display");
  const dir = useStyleField("flexDirection");
  const justify = useStyleField("justifyContent");
  const align = useStyleField("alignItems");
  const effective = d.value ?? d.inherited;
  const flex = effective === "flex" || effective === "inline-flex";
  const column = (dir.value ?? dir.inherited ?? "row").startsWith("column");
  const add = () => setStyles("Mise en page auto", { display: "flex", flexDirection: "column", gap: "16px" });
  const remove = () => setStyles("Retirer la mise en page auto", { display: undefined, flexDirection: undefined, gap: undefined, justifyContent: undefined, alignItems: undefined, flexWrap: undefined, gridTemplateColumns: undefined });
  const POS = ["flex-start", "center", "flex-end"] as const;
  const j = justify.value ?? justify.inherited ?? "flex-start";
  const a = align.value ?? align.inherited ?? "stretch";
  const pad = (
    <div className="grid size-[68px] shrink-0 grid-cols-3 gap-0.5 rounded-lg border border-line bg-panel-2 p-1" role="group" aria-label="Alignement des enfants">
      {POS.flatMap((y) => POS.map((x) => {
        const main = column ? y : x;
        const cross = column ? x : y;
        const on = j === main && (a === cross || (a === "stretch" && cross === "flex-start"));
        return (
          <button key={`${x}${y}`} type="button" title={`Aligner ${({ "flex-start": "début", center: "centre", "flex-end": "fin" } as const)[x]} / ${({ "flex-start": "haut", center: "milieu", "flex-end": "bas" } as const)[y]}`}
            onClick={() => setStyles("Alignement", { justifyContent: main, alignItems: cross })}
            className="flex items-center justify-center rounded-sm hover:bg-accent-soft">
            <span className={cn("rounded-full", on ? "h-1.5 w-3.5 bg-accent" : "size-1 bg-line-strong")} style={on && column ? { width: 6, height: 14 } : undefined} />
          </button>
        );
      }))}
    </div>
  );
  return (
    <Section title="Mise en page auto" defaultOpen actions={
      flex || effective === "grid"
        ? <Button size="icon-sm" onClick={remove} aria-label="Retirer la mise en page auto" title="Retirer"><Minus className="size-3.5" /></Button>
        : <Button size="icon-sm" onClick={add} aria-label="Ajouter une mise en page auto" title="Empiler les enfants avec un écart régulier"><Plus className="size-3.5" /></Button>
    }>
      <StyleSegmented k="display" label="Affichage" options={[
        { value: "block", label: <Square className="size-3" />, title: "Bloc" },
        { value: "flex", label: <Rows3 className="size-3 rotate-90" />, title: "Flex (pile ou ligne)" },
        { value: "grid", label: <Columns3 className="size-3" />, title: "Grille" },
        { value: "inline-block", label: "IB", title: "Bloc en ligne" },
        { value: "none", label: <Eye className="size-3 opacity-40" />, title: "Masqué (display: none)" },
      ]} />
      {flex && (
        <div className="flex gap-3">
          {pad}
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Segmented value={column ? "column" : "row"} onChange={(v) => dir.set(v)} options={[
              { value: "column", label: <ArrowDown className="size-3.5" />, title: "Empiler verticalement" },
              { value: "row", label: <ArrowRight className="size-3.5" />, title: "Aligner horizontalement" },
            ]} />
            <StyleBox k="gap" label={<BetweenHorizontalStart className="size-3" />} title="Écart entre les enfants" list="sf-spacing" />
            <StyleSelect k="flexWrap" label="Retour" options={[{ value: "nowrap", label: "Non" }, { value: "wrap", label: "À la ligne" }]} />
          </div>
        </div>
      )}
      {flex && (
        <StyleSelect k="justifyContent" label="Répartir" options={[
          ["flex-start", "Début"], ["center", "Centre"], ["flex-end", "Fin"], ["space-between", "Espacés"], ["space-around", "Espace autour"], ["space-evenly", "Espace égal"],
        ].map(([value, label]) => ({ value: value!, label: label! }))} />
      )}
      {effective === "grid" && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <StyleBox k="gridTemplateColumns" label={<Columns3 className="size-3" />} title="Nombre de colonnes" />
            <StyleBox k="gap" label={<BetweenHorizontalStart className="size-3" />} title="Écart" list="sf-spacing" />
          </div>
          <StyleSelect k="alignItems" label="Aligner" options={[{ value: "flex-start", label: "Début" }, { value: "center", label: "Centre" }, { value: "flex-end", label: "Fin" }, { value: "stretch", label: "Étirer" }]} />
        </>
      )}
    </Section>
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
    <div className="flex flex-col gap-2 border-b border-line p-4">
      {nodes.length === 1 ? (
        <div className="flex items-center gap-1.5">
          <CommitInput
            value={node.name}
            placeholder={TYPE_LABELS[node.type]}
            ariaLabel="Nom du calque"
            className="flex-1 [&_input]:text-xs [&_input]:font-medium"
            onCommit={(v) => useEditor.getState().commit("Rename", (_p, pg) => renameNode(pg, node.id, v ?? ""))}
          />
          {tagOptions && !isRoot && (
            <Select aria-label="Balise HTML" className="w-20 font-mono" value={node.tag ?? tagOptions[0]} onChange={(e) => useEditor.getState().commit("Change tag", (_p, pg) => setTag(pg, node.id, e.target.value))}>
              {tagOptions.map((t) => <option key={t} value={t}>{`<${t}>`}</option>)}
            </Select>
          )}
        </div>
      ) : (
        <p className="text-xs font-medium">{nodes.length} éléments sélectionnés</p>
      )}
      <div className="flex items-center gap-1.5">
        <span
          className={cn(
            "flex h-6 flex-1 items-center gap-1.5 truncate rounded-md px-2 text-2xs font-medium",
            target.kind === "base" ? "bg-panel-3 text-fg-2" : target.kind === "hover" ? "bg-fuchsia-500/10 text-fuchsia-700" : "bg-warn/15 text-warn",
          )}
          title="Les modifications de style sont enregistrées à ce niveau"
        >
          <span className="size-1.5 rounded-full bg-current" />
          {target.kind === "base" ? "Base · desktop" : target.kind === "hover" ? "État survol" : `${bp?.label} · < ${bp?.below}px`}
        </span>
        <Segmented
          className="w-32"
          value={styleState}
          onChange={(v) => useEditor.getState().set("styleState", v)}
          options={[{ value: "default", label: "Normal", title: "État normal" }, { value: "hover", label: <><MousePointer2 className="mr-0.5 size-3" />Survol</>, title: "État au survol (desktop)" }]}
        />
      </div>
    </div>
  );
}

function PositionInsets() {
  const pos = useStyleField("position");
  const p = pos.value ?? pos.inherited;
  if (!p || p === "static") return null;
  return (
    <div className="grid grid-cols-2 gap-2">
      <StyleBox k="left" label="X" title="Position horizontale (left)" />
      <StyleBox k="top" label="Y" title="Position verticale (top)" />
      <StyleBox k="right" label="→" title="Distance à droite (right)" />
      <StyleBox k="bottom" label="↓" title="Distance en bas (bottom)" />
    </div>
  );
}

function TypographySection() {
  const project = useEditor((s) => s.project);
  const fonts = ["sans", "serif", "mono", ...Object.keys(project?.tokens.fonts ?? {})];
  const family = useStyleField("fontFamily");
  return (
    <Section title="Typographie">
      <Select aria-label="Police" value={family.value ?? ""} onChange={(e) => family.set(e.target.value || undefined)} className="h-8">
        <option value="">{family.inherited ? `${family.inherited} (hérité)` : "Police par défaut"}</option>
        {fonts.map((f) => <option key={f} value={f}>{({ sans: "Sans-serif", serif: "Serif", mono: "Monospace" } as Record<string, string>)[f] ?? f}</option>)}
      </Select>
      <div className="grid grid-cols-2 gap-2">
        <FontWeightSelect />
        <StyleBox k="fontSize" label={<Type className="size-3" />} title="Taille du texte" list="sf-font-size" />
        <StyleBox k="lineHeight" label={<ALargeSmall className="size-3" />} title="Interligne" list="sf-leading" />
        <StyleBox k="letterSpacing" label={<Space className="size-3" />} title="Espacement des lettres" list="sf-tracking" />
      </div>
      <StyleSegmented k="textAlign" label="Aligner" options={[
        { value: "left", label: <AlignLeft className="size-3" />, title: "Gauche" },
        { value: "center", label: <AlignCenter className="size-3" />, title: "Centré" },
        { value: "right", label: <AlignRight className="size-3" />, title: "Droite" },
        { value: "justify", label: <AlignJustify className="size-3" />, title: "Justifié" },
      ]} />
      <ColorField k="color" label="Couleur" />
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-1 text-2xs text-muted hover:text-fg">
          <ChevronRight className="size-3 transition-transform group-open:rotate-90" /> Casse, décoration, style
        </summary>
        <div className="mt-2 flex flex-col gap-2">
          <StyleSelect k="textTransform" label="Casse" options={[{ value: "uppercase", label: "MAJUSCULES" }, { value: "lowercase", label: "minuscules" }, { value: "capitalize", label: "Initiales" }, { value: "none", label: "Normale" }]} />
          <StyleSelect k="textDecoration" label="Déco." options={[{ value: "underline", label: "Souligné" }, { value: "line-through", label: "Barré" }, { value: "none", label: "Aucune" }]} />
          <StyleSelect k="fontStyle" label="Style" options={[{ value: "italic", label: "Italique" }, { value: "normal", label: "Normal" }]} />
        </div>
      </details>
    </Section>
  );
}

const WEIGHT_LABELS: Record<string, string> = {
  thin: "Thin", extralight: "Extra light", light: "Light", normal: "Regular", medium: "Medium", semibold: "Semi bold", bold: "Bold", extrabold: "Extra bold", black: "Black",
};
function FontWeightSelect() {
  const f = useStyleField("fontWeight");
  return (
    <Select aria-label="Graisse" title="Graisse" value={f.value ?? ""} onChange={(e) => f.set(e.target.value || undefined)}>
      <option value="">{f.inherited ? `${WEIGHT_LABELS[f.inherited] ?? f.inherited}` : "Graisse"}</option>
      {Object.entries(TW_THEME.fontWeight).map(([k, v]) => <option key={k} value={k}>{`${WEIGHT_LABELS[k] ?? k} · ${v}`}</option>)}
    </Select>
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
          className="w-full resize-y rounded-md border border-line bg-panel px-2 py-1.5 text-2xs text-fg outline-none hover:border-line-strong focus:border-accent"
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
  if (hasText) items.push(<PropInput key="text" node={node} prop="text" label="Texte" multiline />);
  if (node.type === "link") {
    items.push(
      <datalist key="dl" id="sf-routes">{pages.map((p) => <option key={p.id} value={p.path}>{p.name}</option>)}</datalist>,
      <PropInput key="href" node={node} prop="href" label="Lien" placeholder="https:// ou /page" list="sf-routes" />,
      <Row key="target" label="Ouvrir">
        <Segmented className="flex-1" value={node.props.target === "_blank" ? "_blank" : "_self"}
          onChange={(v) => useEditor.getState().commit("Link target", (_p, pg) => setProp(pg, node.id, "target", v === "_blank" ? "_blank" : undefined))}
          options={[{ value: "_self", label: "Même onglet", title: "Même onglet" }, { value: "_blank", label: "Nouvel onglet", title: "Nouvel onglet" }]} />
      </Row>,
    );
  }
  if (node.type === "image") {
    items.push(
      <Row key="src" label="Source">
        <Select aria-label="Image" value={node.props.src ?? ""} onChange={(e) => useEditor.getState().commit("Set image", (_p, pg) => setProp(pg, node.id, "src", e.target.value))}>
          <option value="/assets/placeholder.svg">Image d'exemple</option>
          {images.map((a) => <option key={a.id} value={`/assets/${a.fileName}`}>{a.name}</option>)}
          {node.props.src && !node.props.src.startsWith("/assets/") && <option value={node.props.src}>{node.props.src}</option>}
        </Select>
      </Row>,
      <PropInput key="url" node={node} prop="src" label="URL" placeholder="https://…" />,
      <PropInput key="alt" node={node} prop="alt" label="Texte alt." placeholder="Décrivez l'image" />,
    );
  }
  if (node.type === "video") {
    items.push(
      <Row key="vsrc" label="Source">
        <Select aria-label="Vidéo" value={node.props.src ?? ""} onChange={(e) => useEditor.getState().commit("Set video", (_p, pg) => setProp(pg, node.id, "src", e.target.value || undefined))}>
          <option value="">—</option>
          {videos.map((a) => <option key={a.id} value={`/assets/${a.fileName}`}>{a.name}</option>)}
        </Select>
      </Row>,
      <Row key="flags" label="Options">
        <div className="flex flex-wrap gap-1">
          {([["controls", "Contrôles"], ["autoPlay", "Lecture auto"], ["muted", "Muet"], ["loop", "En boucle"]] as const).map(([p, plabel]) => (
            <Button key={p} size="sm" variant="subtle" active={node.props[p] === "true"}
              onClick={() => useEditor.getState().commit(`Toggle ${p}`, (_x, pg) => setProp(pg, node.id, p, node.props[p] === "true" ? undefined : "true"))}>
              {plabel}
            </Button>
          ))}
        </div>
      </Row>,
    );
  }
  if (node.type === "icon") {
    items.push(
      <Row key="icon" label="Icône">
        <Select aria-label="Icône" value={node.props.icon} onChange={(e) => useEditor.getState().commit("Set icon", (_p, pg) => setProp(pg, node.id, "icon", e.target.value))}>
          {ICON_NAMES.map((n) => <option key={n} value={n}>{n}</option>)}
        </Select>
      </Row>,
    );
  }
  if (node.type === "input" || node.type === "textarea") {
    if (node.type === "input")
      items.push(
        <Row key="itype" label="Type">
          <Select aria-label="Type de champ" value={node.props.inputType ?? "text"} onChange={(e) => useEditor.getState().commit("Input type", (_p, pg) => setProp(pg, node.id, "inputType", e.target.value))}>
            {["text", "email", "tel", "url", "password", "number", "date", "search"].map((t) => <option key={t}>{t}</option>)}
          </Select>
        </Row>,
      );
    items.push(<PropInput key="name" node={node} prop="name" label="Nom (name)" />, <PropInput key="ph" node={node} prop="placeholder" label="Indication" />);
  }
  if (node.type === "button") {
    items.push(
      <Row key="btype" label="Type">
        <Segmented className="flex-1" value={node.props.buttonType ?? "button"}
          onChange={(v) => useEditor.getState().commit("Button type", (_p, pg) => setProp(pg, node.id, "buttonType", v === "button" ? undefined : v))}
          options={[{ value: "button", label: "Bouton", title: "Bouton simple" }, { value: "submit", label: "Envoi", title: "Envoie le formulaire" }]} />
      </Row>,
    );
  }
  if (node.type === "label") items.push(<PropInput key="for" node={node} prop="htmlFor" label="Pour (id)" />);
  items.push(<PropInput key="id" node={node} prop="elementId" label="Id HTML" placeholder="ancre" />, <PropInput key="aria" node={node} prop="ariaLabel" label="Libellé ARIA" />);
  return <Section title="Contenu">{items}</Section>;
}

const TRIGGERS: { value: Animation["trigger"]; label: string; title: string }[] = [
  { value: "load", label: "Au chargement de la page", title: "Joue quand la page se charge" },
  { value: "scroll", label: "À l'apparition (scroll)", title: "Joue quand l'élément entre dans l'écran au scroll" },
  { value: "scrub", label: "Pendant le scroll (suivi)", title: "Suit la position du scroll pendant que l'élément traverse l'écran" },
  { value: "hover", label: "Au survol", title: "Joue au survol de la souris" },
];
export const EASING_LABELS: Record<Animation["easing"], string> = {
  linear: "Linéaire", ease: "Douce", "ease-in": "Accélération", "ease-out": "Décélération", "ease-in-out": "Accél. + décél.",
  "back-out": "Rebond léger", "back-in-out": "Élastique", "expo-out": "Expo (rapide → lent)", "expo-in-out": "Expo symétrique",
};
const DIRECTION_LABELS: Record<NonNullable<Animation["direction"]>, string> = {
  normal: "Normal", reverse: "Inversé", alternate: "Aller-retour", "alternate-reverse": "Retour-aller",
};

/** Options of an animation <select>: built-ins grouped by category + project timelines. */
export function AnimationOptions() {
  const custom = useEditor((s) => s.project?.animations ?? []);
  return (
    <>
      {(Object.keys(CATEGORY_LABELS) as (keyof typeof CATEGORY_LABELS)[]).map((cat) => (
        <optgroup key={cat} label={CATEGORY_LABELS[cat]}>
          {BUILTIN_ANIMATIONS.filter((a) => a.category === cat).map((a) => <option key={a.name} value={a.name}>{a.label}</option>)}
        </optgroup>
      ))}
      {custom.length > 0 && (
        <optgroup label="Mes animations">
          {custom.map((a) => <option key={a.id} value={a.name}>{a.label}</option>)}
        </optgroup>
      )}
    </>
  );
}

/** "Scène 3D": three.js object drawn in the element (data-sf-3d…, see core/model/scene3d.ts). */
const FORM_ENDPOINT_RE = /\/api\/f\/[A-Za-z0-9_-]{1,64}(\?form=([A-Za-z0-9_-]{1,40}))?$/;
const formSlug = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "formulaire";

/**
 * Where the form sends its answers: StudioFlow (stored on this server, see
 * app/api/f), any URL (Formspree, own backend…) or nowhere.
 */
function FormSection({ node }: { node: SFNode }) {
  const project = useEditor((s) => s.project);
  const page = useEditor((s) => currentPage(s));
  const me = useAuth((s) => s.status?.user);
  const [answers, setAnswers] = useState(false);
  if (!project || !page) return null;
  const action = node.props.action ?? "";
  const match = FORM_ENDPOINT_RE.exec(action);
  const mode = match ? "studioflow" : action ? "url" : "none";
  const name = match?.[2] ?? formSlug(node.name ?? "formulaire");
  const commit = (label: string, props: Record<string, string | undefined>) =>
    useEditor.getState().commit(label, (_p, pg) => { for (const [k, v] of Object.entries(props)) setProp(pg, node.id, k, v); });
  const endpoint = (n: string) => `${window.location.origin}/api/f/${project.id}?form=${formSlug(n)}`;
  // Fields without a name are not sent by the browser.
  const fields: SFNode[] = [];
  const walk = (id: string) => { const n = page.nodes[id]; if (!n) return; if (n.type === "input" || n.type === "textarea") fields.push(n); n.children.forEach(walk); };
  node.children.forEach(walk);
  const unnamed = fields.filter((f) => !f.props.name).length;
  const local = typeof window !== "undefined" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
  return (
    <Section key={node.id} title="Formulaire" defaultOpen>
      <Row label="Envoi">
        <Segmented className="flex-1" value={mode}
          onChange={(v) => commit("Envoi du formulaire", v === "studioflow" ? { action: endpoint(name), method: "post" } : v === "url" ? { action: "https://", method: "post" } : { action: undefined, method: undefined })}
          options={[
            { value: "studioflow", label: "StudioFlow", title: "Les réponses arrivent dans StudioFlow (et votre webhook)" },
            { value: "url", label: "URL", title: "Envoyer à une autre adresse (Formspree, votre serveur…)" },
            { value: "none", label: "Aucun", title: "Le formulaire n’envoie rien" },
          ]} />
      </Row>
      {mode === "studioflow" && (
        <>
          <Row label="Nom">
            <CommitInput ariaLabel="Nom du formulaire" value={name} onCommit={(v) => commit("Nom du formulaire", { action: endpoint(v ?? "") })} />
          </Row>
          <p className="px-3 pb-1 text-2xs leading-snug text-muted">
            Les réponses sont enregistrées sur ce serveur{me?.role === "client" ? "" : " et peuvent être envoyées à un webhook"}.
            {local && " Le site publié doit pouvoir joindre ce serveur : installez StudioFlow sur un serveur accessible pour recevoir de vraies réponses."}
          </p>
          <div className="px-3 pb-2">
            <Button size="sm" variant="outline" className="w-full" onClick={() => setAnswers(true)} data-testid="form-answers">Voir les réponses</Button>
          </div>
          <SubmissionsDialog projectId={project.id} open={answers} onOpenChange={setAnswers} canDelete canConfigure={me?.role !== "client"} />
        </>
      )}
      {mode === "url" && <PropInput node={node} prop="action" label="Adresse" placeholder="https://formspree.io/f/…" />}
      {mode !== "none" && unnamed > 0 && (
        <p className="px-3 pb-2 text-2xs text-warn" role="status">{unnamed} champ{unnamed > 1 ? "s" : ""} sans « Nom (name) » : {unnamed > 1 ? "ils ne seront pas envoyés" : "il ne sera pas envoyé"}.</p>
      )}
    </Section>
  );
}

function SceneSection({ node }: { node: SFNode }) {
  const project = useEditor((s) => s.project);
  const models = project?.assets.filter((a) => a.fileName.toLowerCase().endsWith(".glb")) ?? [];
  const set = (prop: string, v: string | undefined, label = "Scène 3D") =>
    useEditor.getState().commit(label, (_p, pg) => setProp(pg, node.id, prop, v), { coalesce: `prop:${prop}:${node.id}` });
  const shape = isSceneShape(node.props.sceneShape) ? node.props.sceneShape : "cube";
  const color = /^#[0-9a-f]{6}$/i.test(node.props.sceneColor ?? "") ? node.props.sceneColor! : "#2563eb";
  return (
    <Section key={node.id} title="Scène 3D" defaultOpen>
      <Row label="Forme">
        <Select aria-label="Forme 3D" value={shape} onChange={(e) => set("sceneShape", e.target.value)} data-testid="scene-shape">
          {SCENE_SHAPES.map((v) => <option key={v} value={v}>{SCENE_SHAPE_LABELS[v]}</option>)}
        </Select>
      </Row>
      {shape === "model" ? (
        <>
          <Row label="Modèle">
            <Select aria-label="Modèle 3D" value={node.props.sceneModel ?? ""} onChange={(e) => set("sceneModel", e.target.value || undefined)} data-testid="scene-model">
              <option value="">{models.length ? "Choisir un fichier .glb…" : "Importez un .glb dans Médias"}</option>
              {models.map((a) => <option key={a.id} value={`/assets/${a.fileName}`}>{a.name}</option>)}
              {node.props.sceneModel && !node.props.sceneModel.startsWith("/assets/") && <option value={node.props.sceneModel}>{node.props.sceneModel}</option>}
            </Select>
          </Row>
          <PropInput node={node} prop="sceneModel" label="URL" placeholder="https://…/modele.glb" />
        </>
      ) : (
        <Row label="Couleur">
          <input type="color" aria-label="Couleur de l'objet 3D" value={color} onChange={(e) => set("sceneColor", e.target.value)}
            className="h-7 w-9 shrink-0 cursor-pointer rounded border border-line bg-transparent p-0.5" data-testid="scene-color" />
          <TextInput aria-label="Couleur (hex)" value={color} key={color} onChange={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && set("sceneColor", e.target.value)}
            onKeyDown={(e) => e.stopPropagation()} className="font-mono" />
        </Row>
      )}
      <Row label="Rotation">
        <Segmented className="flex-1" value={SCENE_SPEEDS.some((o) => o.value === node.props.sceneSpin) ? node.props.sceneSpin : "1"}
          options={SCENE_SPEEDS.map((o) => ({ value: o.value, label: o.label }))} onChange={(v) => set("sceneSpin", v)} />
      </Row>
      <p className="text-2xs leading-relaxed text-muted">
        Objet animé avec three.js, orientable à la souris ou au doigt sur le site. La hauteur se règle dans Taille ; le fond de l'élément reste visible derrière l'objet.
      </p>
    </Section>
  );
}

/** "Au clic": show / hide / toggle / tab another element (data-sf-action + data-sf-target). */
function ClickSection({ node }: { node: SFNode }) {
  const page = useEditor((s) => currentPage(s))!;
  const s = useEditor.getState;
  const action = isClickAction(node.props.clickAction) ? node.props.clickAction : undefined;
  const target = clickTargetNode(page, node);
  const candidates = Object.values(page.nodes).filter((n) => n.id !== node.id && n.id !== page.rootId);
  const label = (n: SFNode) => {
    const text = n.props.text ? ` « ${n.props.text.slice(0, 24)}${n.props.text.length > 24 ? "…" : ""} »` : "";
    return `${n.name ?? TYPE_LABELS[n.type]}${n.name ? "" : text}${n.props.elementId ? ` (#${n.props.elementId})` : ""}`;
  };
  const setAction = (v: string) =>
    s().commit("Interaction", (_p, pg) => {
      setProp(pg, node.id, "clickAction", v || undefined);
      if (!v) setProp(pg, node.id, "clickTarget", undefined);
    });
  const setTarget = (targetId: string) => {
    let hidden = false;
    s().commit("Interaction", (_p, pg) => {
      if (!targetId) return setProp(pg, node.id, "clickTarget", undefined);
      setProp(pg, node.id, "clickTarget", ensureElementId(pg, targetId));
      // A menu or a detail opened by a click usually starts hidden.
      const t = pg.nodes[targetId]!;
      if ((action === "toggle" || action === "show") && t.props.hidden === undefined) {
        t.props.hidden = "true";
        hidden = true;
      }
    });
    if (hidden) s().notify("L'élément ciblé est masqué au chargement (modifiable dans ses interactions)", "ok");
  };
  return (
    <Section key={node.id} title="Au clic" defaultOpen
      actions={<MousePointer2 className="size-3 text-muted" />}>
      <Row label="Action">
        <Select aria-label="Action au clic" value={action ?? ""} onChange={(e) => setAction(e.target.value)} data-testid="click-action">
          <option value="">Aucune</option>
          {CLICK_ACTIONS.map((a: ClickAction) => <option key={a} value={a}>{CLICK_ACTION_LABELS[a]}</option>)}
        </Select>
      </Row>
      {action && (
        <Row label="Cible">
          <Select aria-label="Élément ciblé" value={target?.id ?? ""} onChange={(e) => setTarget(e.target.value)} data-testid="click-target">
            <option value="">Choisir un élément…</option>
            {node.props.clickTarget && !target && <option value="" disabled>#{node.props.clickTarget} (introuvable)</option>}
            {candidates.map((n) => <option key={n.id} value={n.id}>{label(n)}</option>)}
          </Select>
          {target && (
            <Button size="icon" title="Sélectionner la cible" aria-label="Sélectionner la cible" onClick={() => s().select([target.id])}>
              <ArrowRight className="size-3" />
            </Button>
          )}
        </Row>
      )}
      <Row label="Au départ">
        <Segmented className="flex-1" value={node.props.hidden === "true" ? "hidden" : "visible"}
          options={[{ value: "visible", label: "Visible" }, { value: "hidden", label: "Masqué" }]}
          onChange={(v) => s().commit("Masqué au chargement", (_p, pg) => setProp(pg, node.id, "hidden", v === "hidden" ? "true" : undefined))} />
      </Row>
      <p className="text-2xs leading-relaxed text-muted">
        {action === "tab"
          ? "Onglet : la cible s'affiche et ses éléments voisins (les autres panneaux) se masquent."
          : "Les éléments masqués restent visibles sur le canvas (pointillés orange) pour pouvoir les modifier. Essayez dans l'aperçu."}
      </p>
    </Section>
  );
}

function AnimationSection({ node }: { node: SFNode }) {
  const a = node.animation;
  const project = useEditor((s) => s.project)!;
  const s = useEditor.getState;
  const commitAnim = (next: Animation | undefined) =>
    s().commit("Animation", (_p, pg) => setAnimation(pg, node.id, next), { coalesce: `anim:${node.id}` });
  const update = (patch: Partial<Animation>) => a && commitAnim({ ...a, ...patch });
  const choose = (name: string) => {
    if (!name) return commitAnim(undefined);
    const builtin = BUILTIN_ANIMATIONS.find((b) => b.name === name);
    const base: Animation = a ?? { preset: name, trigger: "scroll", duration: 600, delay: 0, easing: "ease-out" };
    // A new built-in brings its own recommended settings (e.g. loops are infinite).
    const next: Animation = builtin && (!a || BUILTIN_ANIMATIONS.find((b) => b.name === a.preset)?.category !== builtin.category)
      ? { delay: base.delay, iterations: undefined, direction: undefined, ...builtin.defaults, preset: name }
      : { ...base, preset: name };
    if (next.iterations === undefined) delete next.iterations;
    if (next.direction === undefined) delete next.direction;
    commitAnim(next);
    setTimeout(() => playNode(useEditor.getState().project!, node.id, next), 30);
  };
  const custom = a ? project.animations.find((x) => x.name === a.preset) : undefined;
  const stagger = () => {
    const raw = window.prompt("Décalage entre chaque enfant (ms)", "100");
    if (raw === null) return;
    const step = Number(raw);
    if (!Number.isFinite(step) || step < 0) return s().notify("Décalage invalide", "error");
    let count = 0;
    s().commit("Cascade", (_p, pg) => { count = staggerChildren(pg, node.id, step); });
    s().notify(`Animation appliquée en cascade à ${count} enfant${count > 1 ? "s" : ""}`, "ok");
    setTimeout(() => {
      const st = useEditor.getState();
      const pg = currentPage(st);
      if (st.project && pg) playPage(st.project, pg);
    }, 30);
  };

  return (
    <Section key={`${node.id}:${!!a}`} title="Animation" defaultOpen actions={a ? <Button size="sm" onClick={() => commitAnim(undefined)} aria-label="Retirer l'animation"><X className="size-3" /></Button> : undefined}>
      <Row label="Effet">
        <Select aria-label="Effet d'animation" value={a?.preset ?? ""} onChange={(e) => choose(e.target.value)}>
          <option value="">Aucune</option>
          <AnimationOptions />
          {a && !BUILTIN_ANIMATIONS.some((b) => b.name === a.preset) && !custom && <option value={a.preset}>{a.preset} (introuvable)</option>}
        </Select>
      </Row>
      {a && (
        <>
          <Row label="Quand">
            <Select aria-label="Déclencheur" value={a.trigger} onChange={(e) => update({ trigger: e.target.value as Animation["trigger"] })}>
              {TRIGGERS.map((t) => <option key={t.value} value={t.value} title={t.title}>{t.label}</option>)}
            </Select>
          </Row>
          <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
            <Row label="Durée"><CommitInput value={String(a.duration)} suffix="ms" onCommit={(v) => v && /^\d+$/.test(v) && update({ duration: Math.min(20000, Math.max(50, Number(v))) })} ariaLabel="Durée (ms)" /></Row>
            <Row label="Délai"><CommitInput value={String(a.delay)} suffix="ms" onCommit={(v) => update({ delay: v && /^\d+$/.test(v) ? Math.min(20000, Number(v)) : 0 })} ariaLabel="Délai (ms)" /></Row>
          </div>
          <Row label="Courbe">
            <Select aria-label="Courbe d'accélération" value={a.easing} onChange={(e) => update({ easing: e.target.value as Animation["easing"] })}>
              {ANIMATION_EASINGS.map((v) => <option key={v} value={v}>{EASING_LABELS[v]}</option>)}
            </Select>
          </Row>
          <Row label="Répéter">
              <Select aria-label="Répétitions" value={String(a.iterations ?? 1)} onChange={(e) => update({ iterations: Number(e.target.value) })}>
                {[1, 2, 3, 4, 5, 10].map((n) => <option key={n} value={n}>{n}×</option>)}
                <option value={0}>∞ En boucle</option>
              </Select>
          </Row>
          <Row label="Sens">
              <Select aria-label="Sens de lecture" value={a.direction ?? "normal"} onChange={(e) => update({ direction: e.target.value as Animation["direction"] })}>
                {ANIMATION_DIRECTIONS.map((d) => <option key={d} value={d}>{DIRECTION_LABELS[d]}</option>)}
              </Select>
          </Row>
          <div className="flex flex-wrap gap-1">
            <Button size="sm" variant="subtle" onClick={() => playNode(project, node.id, a) || s().notify("Impossible de lire cette animation ici", "error")}>
              <Play className="size-3" /> Lire
            </Button>
            <Button size="sm" variant="subtle" disabled={!node.children.length} onClick={stagger} title="Applique cette animation à chaque enfant avec un délai croissant">
              <ListOrdered className="size-3" /> Cascade
            </Button>
            <Button size="sm" variant="subtle" onClick={() => {
              const st = s();
              if (custom) st.set("animationEditId", custom.id);
              else {
                const builtin = BUILTIN_ANIMATIONS.find((b) => b.name === a.preset);
                let id = "";
                st.commit("Nouvelle animation", (p, pg) => {
                  const def = addAnimationDef(p, `${builtin?.label ?? a.preset} perso`, builtin?.keyframes);
                  id = def.id;
                  pg.nodes[node.id]!.animation!.preset = def.name;
                });
                st.set("animationEditId", id);
              }
              st.set("leftTab", "animations");
            }} title={custom ? "Ouvrir la timeline de cette animation" : "Créer une copie modifiable de cet effet"}>
              <SlidersHorizontal className="size-3" /> {custom ? "Timeline" : "Personnaliser"}
            </Button>
          </div>
          <p className="text-2xs leading-relaxed text-muted">
            {a.trigger === "hover" ? "Joue au survol dans l'aperçu et le site exporté." : a.trigger === "load" ? "Joue au chargement de la page." : "Animation pilotée par le scroll (CSS natif)."}
            {" "}Désactivée automatiquement si l'utilisateur préfère réduire les animations.
          </p>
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
    if (bad) return useEditor.getState().notify(`Classe invalide : ${bad}`, "error");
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
      <p className="text-2xs leading-relaxed text-muted">Tapez des classes Tailwind : celles reconnues deviennent des propriétés visuelles, les autres sont conservées dans le code.</p>
      <div className="flex gap-1">
        <TextInput value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") add(); }} placeholder="ex. backdrop-blur-sm" className="font-mono" aria-label="Ajouter des classes" />
        <Button size="sm" variant="subtle" onClick={add}>Ajouter</Button>
      </div>
      <div className="flex flex-wrap gap-1">
        {node.extraClasses.map((c) => (
          <span key={c} className="flex items-center gap-1 rounded bg-panel-3 py-0.5 pl-1.5 pr-0.5 font-mono text-2xs text-fg-2">
            {c}
            <button type="button" aria-label={`Retirer ${c}`} className="rounded p-0.5 hover:bg-line-strong"
              onClick={() => useEditor.getState().commit("Remove class", (_p, pg) => { const n = pg.nodes[node.id]!; n.extraClasses = n.extraClasses.filter((x) => x !== c); })}>
              <X className="size-2.5" />
            </button>
          </span>
        ))}
      </div>
    </Section>
  );
}

function EmptyState({ section }: { section: "design" | "interactions" }) {
  const shortcuts: [string, string][] = [
    ["Sélectionner le parent", "Échap"], ["Sélection multiple", "⇧ Clic"], ["Modifier le texte", "Double-clic"], ["Dupliquer", "⌘ D"],
    ["Grouper", "⌘ G"], ["Copier / Coller", "⌘ C / ⌘ V"], ["Supprimer", "⌫"], ["Annuler / Rétablir", "⌘ Z / ⇧⌘ Z"],
    ["Se déplacer", "Espace + glisser"], ["Zoom", "⌘ + molette"], ["Ajuster", "⇧ 1"],
  ];
  return (
    <div className="flex h-full flex-col gap-4 overflow-auto p-4 text-2xs text-muted">
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-line-strong px-4 py-8 text-center">
        <MousePointer2 className="size-6 text-accent" />
        <p className="text-xs font-medium text-fg">Aucun élément sélectionné</p>
        <p>{section === "design" ? "Cliquez sur un élément de la page pour modifier sa taille, sa mise en page, ses couleurs et son texte." : "Sélectionnez un élément pour lui ajouter une animation d'entrée, au scroll ou au survol."}</p>
        <div className="mt-2 flex w-full flex-col gap-1.5">
          <Button variant="outline" onClick={() => useEditor.getState().set("leftTab", "add")}><Plus className="size-3" /> Ajouter un bloc</Button>
          <Button variant="outline" onClick={() => useEditor.getState().set("leftTab", "assistant")}><Sparkles className="size-3" /> Demander à Claude</Button>
        </div>
      </div>
      <div className="rounded-xl border border-line p-3">
        <p className="mb-2 text-xs font-semibold text-fg">Raccourcis</p>
        {shortcuts.map(([a, b]) => (
          <div key={a} className="flex justify-between py-0.5"><span>{a}</span><kbd className="font-mono text-fg-2">{b}</kbd></div>
        ))}
      </div>
    </div>
  );
}

/** Linked component: what is shared, variant picker, detach. */
function ComponentSection() {
  const page = useEditor((s) => currentPage(s));
  const project = useEditor((s) => s.project);
  const selection = useEditor((s) => s.selection);
  const rootId = selectedInstance(page ?? undefined, selection);
  const inst = rootId ? page?.nodes[rootId]?.instance : undefined;
  const component = inst && project?.components.find((c) => c.id === inst.componentId);
  if (!rootId || !inst || !component || !project) return null;
  const copies = countInstances(project, component.id);
  const variant = component.variants.find((v) => v.id === inst.variantId);
  return (
    <section className="border-b border-line bg-component-soft/60 px-4 py-3" data-testid="component-section">
      <div className="flex items-center gap-2">
        <span className="flex size-6 items-center justify-center rounded-md bg-component text-white"><Component className="size-3.5" /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold">{component.name}</p>
          <p className="text-2xs text-muted">{copies} copie{copies > 1 ? "s" : ""} liée{copies > 1 ? "s" : ""}</p>
        </div>
        <Button size="sm" variant="outline" onClick={() => detach(rootId)} title="Rendre cette copie indépendante" data-testid="detach-component">
          <Unlink className="size-3" /> Détacher
        </Button>
      </div>
      <p className="mt-2 text-2xs leading-relaxed text-fg-2">
        Le style et la structure sont partagés : vos modifications s&apos;appliquent à toutes les copies{variant ? ` en variante « ${variant.name} »` : ""}.
        Les textes, liens et images restent propres à cette copie.
      </p>
      <div className="mt-2.5 flex items-center gap-1.5">
        <span className="w-14 shrink-0 text-2xs text-muted">Variante</span>
        <Select
          aria-label="Variante"
          data-testid="variant-select"
          className="min-w-0 flex-1"
          value={inst.variantId ?? ""}
          onChange={(e) => chooseVariant(rootId, e.target.value || undefined)}
        >
          <option value="">Par défaut</option>
          {component.variants.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </Select>
        <Button size="sm" variant="outline" aria-label="Nouvelle variante" title="Nouvelle variante à partir de ce style" data-testid="add-variant" onClick={() => newVariant(rootId)}>
          <Plus className="size-3" />
        </Button>
      </div>
      {variant && (
        <div className="mt-1.5 flex items-center gap-1.5">
          <span className="w-14 shrink-0 text-2xs text-muted">Nom</span>
          <div className="min-w-0 flex-1"><CommitInput key={variant.id} ariaLabel="Nom de la variante" value={variant.name}
            onCommit={(v) => { if (v?.trim()) renameVariantOf(component.id, variant.id, v); }} /></div>
          <Button size="sm" variant="ghost" aria-label="Supprimer la variante" title="Supprimer la variante" onClick={() => deleteVariant(component.id, variant.id)}>
            <Trash2 className="size-3" />
          </Button>
        </div>
      )}
    </section>
  );
}
