"use client";
import {
  ANIMATION_DIRECTIONS, ANIMATION_EASINGS, BUILTIN_ANIMATIONS, CATEGORY_LABELS, CLASS_RE, ICON_NAMES, TW_THEME, addAnimationDef, parseClassList,
  renameNode, setAnimation, setProp, setStyle, setTag, staggerChildren, type Animation, type SFNode,
} from "@studioflow/core";
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, ArrowDown, ArrowRight, Columns3, Eye, Image as ImageIcon, MousePointer2,
  ListOrdered, Play, Rows3, SlidersHorizontal, Square, X,
} from "lucide-react";
import { playNode, playPage } from "../animation/play";
import { TYPE_LABELS } from "../left/LayersPanel";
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
        <Section title="Disposition">
          <StyleSegmented k="display" label="Affichage" options={[
            { value: "block", label: <Square className="size-3" />, title: "Bloc" },
            { value: "flex", label: <Rows3 className="size-3 rotate-90" />, title: "Flex" },
            { value: "grid", label: <Columns3 className="size-3" />, title: "Grid" },
            { value: "inline-block", label: "IB", title: "Bloc en ligne" },
            { value: "none", label: <Eye className="size-3 opacity-40" />, title: "Masqué (display: none)" },
          ]} />
          <FlexGridControls display={display} />
          <StyleSelect k="position" label="Position" options={[["static", "Normale"], ["relative", "Relative"], ["absolute", "Absolue"], ["fixed", "Fixe"], ["sticky", "Collante"]].map(([value, label]) => ({ value: value!, label: label! }))} />
          <PositionInsets />
          <div className="grid grid-cols-2 gap-1.5">
            <StyleInput k="zIndex" label="Z-index" />
            <StyleInput k="order" label="Ordre" />
          </div>
          <StyleSelect k="overflow" label="Débord." options={[["visible", "Visible"], ["hidden", "Masqué"], ["auto", "Auto"], ["scroll", "Défilement"], ["clip", "Rogné"]].map(([value, label]) => ({ value: value!, label: label! }))} />
          <StyleSelect k="flex" label="Flex enfant" options={[{ value: "1", label: "Remplir (flex-1)" }, { value: "auto", label: "Auto" }, { value: "none", label: "Fixe" }, { value: "initial", label: "Initial" }]} />
          <StyleInput k="gridColumn" label="Span col." />
        </Section>
        <Section title="Dimensions">
          <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
            <StyleInput k="width" label="L" list="sf-size" />
            <StyleInput k="height" label="H" list="sf-size" />
            <StyleInput k="minWidth" label="L min" list="sf-size" />
            <StyleInput k="minHeight" label="H min" list="sf-size" />
            <StyleInput k="maxWidth" label="L max" list="sf-size" />
            <StyleInput k="maxHeight" label="H max" list="sf-size" />
          </div>
          {(node.type === "image" || node.type === "video") && (
            <>
              <StyleSelect k="objectFit" label="Cadrage" options={[["cover", "Couvrir"], ["contain", "Contenir"], ["fill", "Étirer"], ["none", "Taille réelle"], ["scale-down", "Réduire"]].map(([value, label]) => ({ value: value!, label: label! }))} />
            </>
          )}
          <StyleInput k="aspectRatio" label="Ratio" />
        </Section>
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
        <Section title="Bordure">
          <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
            <StyleInput k="borderWidth" label="Épaisseur" />
            <StyleInput k="borderRadius" label="Arrondi" list="sf-radius" />
            <StyleInput k="borderTopWidth" label="Haut" />
            <StyleInput k="borderBottomWidth" label="Bas" />
          </div>
          <StyleSelect k="borderStyle" label="Style" options={[["solid", "Pleine"], ["dashed", "Tirets"], ["dotted", "Pointillés"], ["double", "Double"], ["none", "Aucune"]].map(([value, label]) => ({ value: value!, label: label! }))} />
          <ColorField k="borderColor" label="Couleur" />
          <StyleInput k="boxShadow" label="Ombre" list="sf-shadow" />
        </Section>
        <Section title="Effets & transitions" defaultOpen={false}>
          <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
            <StyleInput k="scale" label="Échelle %" />
            <StyleInput k="translateY" label="Décal. Y" />
          </div>
          <StyleSelect k="transition" label="Transition" options={[["default", "Standard"], ["all", "Tout"], ["colors", "Couleurs"], ["opacity", "Opacité"], ["shadow", "Ombre"], ["transform", "Transformations"], ["none", "Aucune"]].map(([value, label]) => ({ value: value!, label: label! }))} />
          <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
            <StyleInput k="duration" label="Durée ms" />
            <StyleSelect k="ease" label="Courbe" options={[["linear", "Linéaire"], ["in", "Accélération"], ["out", "Décélération"], ["in-out", "Accél. + décél."]].map(([value, label]) => ({ value: value!, label: label! }))} />
          </div>
          <StyleSelect k="cursor" label="Curseur" options={[["pointer", "Main"], ["default", "Flèche"], ["text", "Texte"], ["move", "Déplacer"], ["grab", "Saisir"], ["not-allowed", "Interdit"]].map(([value, label]) => ({ value: value!, label: label! }))} />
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
            target.kind === "base" ? "bg-panel-3 text-fg-2" : target.kind === "hover" ? "bg-fuchsia-500/15 text-fuchsia-300" : "bg-warn/15 text-warn",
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

function FlexGridControls({ display }: { display: string | undefined }) {
  const d = useStyleField("display");
  const effective = d.value ?? d.inherited ?? display;
  if (effective === "flex" || effective === "inline-flex") {
    return (
      <>
        <StyleSegmented k="flexDirection" label="Direction" options={[
          { value: "row", label: <ArrowRight className="size-3" />, title: "Ligne" },
          { value: "column", label: <ArrowDown className="size-3" />, title: "Colonne" },
          { value: "row-reverse", label: <ArrowRight className="size-3 rotate-180" />, title: "Ligne inversée" },
          { value: "column-reverse", label: <ArrowDown className="size-3 rotate-180" />, title: "Colonne inversée" },
        ]} />
        <StyleSelect k="justifyContent" label="Répartir" options={[
          ["flex-start", "Début"], ["center", "Centre"], ["flex-end", "Fin"], ["space-between", "Espacés"], ["space-around", "Espace autour"], ["space-evenly", "Espace égal"],
        ].map(([value, label]) => ({ value: value!, label: label! }))} />
        <StyleSelect k="alignItems" label="Aligner" options={[
          ["flex-start", "Début"], ["center", "Centre"], ["flex-end", "Fin"], ["stretch", "Étirer"], ["baseline", "Ligne de base"],
        ].map(([value, label]) => ({ value: value!, label: label! }))} />
        <StyleSelect k="flexWrap" label="Retour" options={[{ value: "nowrap", label: "Sur une ligne" }, { value: "wrap", label: "À la ligne" }, { value: "wrap-reverse", label: "À la ligne inversé" }]} />
        <StyleInput k="gap" label="Écart" list="sf-spacing" />
      </>
    );
  }
  if (effective === "grid") {
    return (
      <>
        <StyleInput k="gridTemplateColumns" label="Colonnes" />
        <StyleInput k="gap" label="Écart" list="sf-spacing" />
        <StyleSelect k="alignItems" label="Aligner" options={[{ value: "flex-start", label: "Début" }, { value: "center", label: "Centre" }, { value: "flex-end", label: "Fin" }, { value: "stretch", label: "Étirer" }]} />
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
      <StyleInput k="top" label="Haut" />
      <StyleInput k="right" label="Droite" />
      <StyleInput k="bottom" label="Bas" />
      <StyleInput k="left" label="Gauche" />
    </div>
  );
}

function TypographySection() {
  return (
    <Section title="Typographie">
      <StyleInput k="fontFamily" label="Police" list="sf-fonts" />
      <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
        <StyleInput k="fontSize" label="Taille" list="sf-font-size" />
        <StyleSelect k="fontWeight" label="Graisse" options={Object.entries(TW_THEME.fontWeight).map(([k, v]) => ({ value: k, label: `${v} ${k}` }))} />
        <StyleInput k="lineHeight" label="Interligne" list="sf-leading" />
        <StyleInput k="letterSpacing" label="Approche" list="sf-tracking" />
      </div>
      <StyleSegmented k="textAlign" label="Aligner" options={[
        { value: "left", label: <AlignLeft className="size-3" />, title: "Gauche" },
        { value: "center", label: <AlignCenter className="size-3" />, title: "Centré" },
        { value: "right", label: <AlignRight className="size-3" />, title: "Droite" },
        { value: "justify", label: <AlignJustify className="size-3" />, title: "Justifié" },
      ]} />
      <ColorField k="color" label="Couleur" />
      <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
        <StyleSelect k="textTransform" label="Casse" options={[{ value: "uppercase", label: "MAJUSCULES" }, { value: "lowercase", label: "minuscules" }, { value: "capitalize", label: "Initiales" }, { value: "none", label: "Normale" }]} />
        <StyleSelect k="textDecoration" label="Déco." options={[{ value: "underline", label: "Souligné" }, { value: "line-through", label: "Barré" }, { value: "none", label: "Aucune" }]} />
      </div>
      <StyleSelect k="fontStyle" label="Style" options={[{ value: "italic", label: "Italique" }, { value: "normal", label: "Normal" }]} />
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
    <Section key={`${node.id}:${!!a}`} title="Animation" defaultOpen={!!a} actions={a ? <Button size="sm" onClick={() => commitAnim(undefined)} aria-label="Retirer l'animation"><X className="size-3" /></Button> : undefined}>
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

function EmptyState() {
  const shortcuts: [string, string][] = [
    ["Sélectionner le parent", "Échap"], ["Sélection multiple", "⇧ Clic"], ["Modifier le texte", "Double-clic"], ["Dupliquer", "⌘ D"],
    ["Grouper", "⌘ G"], ["Copier / Coller", "⌘ C / ⌘ V"], ["Supprimer", "⌫"], ["Annuler / Rétablir", "⌘ Z / ⇧⌘ Z"],
    ["Se déplacer", "Espace + glisser"], ["Zoom", "⌘ + molette"], ["Ajuster", "⇧ 1"],
  ];
  return (
    <div className="flex h-full flex-col gap-4 p-4 text-2xs text-muted">
      <div className="flex flex-col items-center gap-2 py-6 text-center">
        <ImageIcon className="size-6 text-line-strong" />
        <p className="text-xs text-fg-2">Aucun élément sélectionné</p>
        <p>Cliquez sur un élément du canvas ou des calques pour modifier ses propriétés.</p>
      </div>
      <div className="rounded-lg border border-line p-3">
        <p className="mb-2 font-semibold uppercase tracking-wider text-fg-2">Raccourcis</p>
        {shortcuts.map(([a, b]) => (
          <div key={a} className="flex justify-between py-0.5"><span>{a}</span><kbd className="font-mono text-fg-2">{b}</kbd></div>
        ))}
      </div>
    </div>
  );
}
