/**
 * Built-in component library. Each entry builds a fresh fragment of plain
 * document nodes: once inserted, a component is fully editable and generates
 * clean, idiomatic Tailwind code.
 */
import { insertFragment, type Fragment } from "../model/operations";
import type { Style } from "../model/schema";
import {
  build, fadeUp, flexCol, flexRow, grid, heading, icon, image, inner, mxAuto, pad, paragraph,
  primaryButton, px, py, secondaryButton, section, type Spec,
} from "./builder";

export type TemplateCategory = "basic" | "layout" | "navigation" | "hero" | "content" | "commerce" | "forms" | "footer";

export interface TemplateEntry {
  id: string;
  label: string;
  category: TemplateCategory;
  /** Variant label when several entries share a family (e.g. Hero / Split). */
  variant?: string;
  description: string;
  create: () => Fragment;
}

const muted = { color: "zinc-600" };

// ----------------------------------------------------------------- basics

const basics: TemplateEntry[] = [
  { id: "section", label: "Section", category: "layout", description: "Section pleine largeur avec marges verticales",
    create: () => build({ type: "container", tag: "section", name: "Section", s: { ...py("80px"), ...px("24px") }, m: py("48px") }) },
  { id: "container", label: "Conteneur", category: "layout", description: "Bloc centré à largeur maximale",
    create: () => build({ type: "container", s: { width: "full", maxWidth: "6xl", ...mxAuto, ...pad("16px") } }) },
  { id: "flex-row", label: "Ligne", category: "layout", description: "Disposition flex horizontale",
    create: () => build({ type: "container", s: flexRow("16px", pad("16px")), m: { flexDirection: "column", alignItems: "stretch" } }) },
  { id: "flex-col", label: "Pile", category: "layout", description: "Disposition flex verticale",
    create: () => build({ type: "container", s: flexCol("16px", pad("16px")) }) },
  { id: "grid", label: "Grille", category: "layout", description: "Grille responsive à 3 colonnes",
    create: () => build({ type: "container", s: { ...grid("3", "24px"), ...pad("16px") }, t: { gridTemplateColumns: "2" }, m: { gridTemplateColumns: "1" } }) },
  { id: "heading", label: "Titre", category: "basic", description: "Titre (h2)",
    create: () => build(heading("Un titre qui donne envie", 2, { fontSize: "3xl", fontWeight: "bold", letterSpacing: "tight" })) },
  { id: "paragraph", label: "Paragraphe", category: "basic", description: "Texte courant",
    create: () => build(paragraph("Décrivez ici votre proposition de valeur en une ou deux phrases claires.", { fontSize: "base", lineHeight: "relaxed", ...muted })) },
  { id: "button", label: "Bouton", category: "basic", description: "Appel à l'action principal",
    create: () => build({
      type: "button", text: "Découvrir nos services",
      s: { borderRadius: "lg", backgroundColor: "#2563eb", color: "white", ...px("24px", "12px"), fontWeight: "medium", transition: "colors", cursor: "pointer" },
      hover: { backgroundColor: "#1d4ed8" },
    }) },
  { id: "link", label: "Lien", category: "basic", description: "Lien texte",
    create: () => build({ type: "link", text: "En savoir plus", props: { href: "#" }, s: { color: "primary", fontWeight: "medium", textDecoration: "underline" } }) },
  { id: "image", label: "Image", category: "basic", description: "Image responsive",
    create: () => build(image("Image", { borderRadius: "xl", aspectRatio: "video" })) },
  { id: "video", label: "Vidéo", category: "basic", description: "Lecteur vidéo HTML5",
    create: () => build({ type: "video", props: { controls: "true", src: "" }, s: { width: "full", borderRadius: "xl", backgroundColor: "black" } }) },
  { id: "icon", label: "Icône", category: "basic", description: "Icône Lucide",
    create: () => build(icon("Sparkles", { width: "24px", height: "24px", color: "primary" })) },
  { id: "divider", label: "Séparateur", category: "basic", description: "Ligne horizontale",
    create: () => build({ type: "divider", s: { borderColor: "zinc-200", ...py("0px"), marginTop: "24px", marginBottom: "24px" } }) },
  { id: "spacer", label: "Espace", category: "basic", description: "Espace vertical",
    create: () => build({ type: "spacer", s: { height: "48px" } }) },
];

// ----------------------------------------------------------------- blocks

/** Short random suffix: HTML ids stay unique when a block is inserted several times. */
const uid = () => Math.random().toString(36).slice(2, 6);


/** A navigation link inside its `li` (sites.ts relinks them to the project's pages). */
const navLink = (text: string, s: Style): Spec => ({
  type: "container", tag: "li", children: [{ type: "link", text, props: { href: "#" }, s, hover: { color: "primary" } }],
});
const NAV_ITEMS = ["Produit", "Tarifs", "Ressources"];

/**
 * Sticky navbar. Below 768px the links move into a panel opened by the ☰ button
 * (click interaction `toggle`, see model/interactions.ts): the panel starts `hidden`
 * and is only displayed on mobile.
 */
const navbar = (): Spec => {
  const menuId = "menu-mobile";
  return {
    type: "container", tag: "header", name: "Navbar",
    s: { position: "sticky", top: "0px", zIndex: "40", borderBottomWidth: "1px", borderColor: "zinc-200", backgroundColor: "white/90" },
    children: [{
      type: "container", tag: "nav", s: { ...flexRow("24px"), justifyContent: "space-between", maxWidth: "6xl", ...mxAuto, ...px("24px", "16px") },
      children: [
        { type: "link", name: "Logo", props: { href: "/" }, s: flexRow("8px"), children: [
          { type: "container", s: { width: "32px", height: "32px", borderRadius: "lg", backgroundColor: "primary" } },
          { type: "text", tag: "span", text: "Marque", s: { fontWeight: "bold", fontSize: "lg", letterSpacing: "tight" } },
        ] },
        { type: "container", tag: "ul", name: "Liens", s: flexRow("32px"), m: { display: "none" },
          children: NAV_ITEMS.map((t) => navLink(t, { fontSize: "base", fontWeight: "medium", color: "zinc-800", transition: "colors" })) },
        { type: "container", name: "Actions", s: flexRow("8px"), children: [
          primaryButton("Commencer", { ...px("16px", "8px") }),
          { type: "button", name: "Bouton menu", props: { clickAction: "toggle", clickTarget: menuId, ariaLabel: "Ouvrir le menu" },
            s: { display: "none", borderRadius: "lg", ...pad("8px"), cursor: "pointer" }, hover: { backgroundColor: "zinc-100" },
            m: { display: "flex", alignItems: "center", justifyContent: "center" },
            children: [icon("Menu", { width: "24px", height: "24px" })] },
        ] },
      ],
    }, {
      type: "container", name: "Menu mobile", props: { elementId: menuId, hidden: "true" },
      s: { display: "none" }, m: { display: "block", borderTopWidth: "1px", borderColor: "zinc-200", backgroundColor: "white" },
      children: [{ type: "container", tag: "ul", name: "Liens mobile", s: flexCol("4px", { ...px("24px", "16px") }),
        children: NAV_ITEMS.map((t) => navLink(t, { display: "block", ...py("10px"), fontSize: "lg", fontWeight: "medium", color: "zinc-900" })) }],
    }],
  };
};

const heroCentered = (): Spec => section("Hero", { textAlign: "center", backgroundColor: "white" }, [
  inner([
    { type: "text", tag: "span", text: "Nouveau · Version 2.0", s: { display: "inline-block", borderRadius: "full", backgroundColor: "zinc-100", ...px("12px", "4px"), fontSize: "xs", fontWeight: "medium", color: "zinc-700" } },
    heading("Créez des sites remarquables, sans compromis", 1, { fontSize: "6xl", fontWeight: "bold", letterSpacing: "tight", lineHeight: "tight", maxWidth: "3xl", ...mxAuto }, { fontSize: "4xl" }),
    paragraph("Concevez visuellement, obtenez un code React propre et livrez plus vite que jamais.", { fontSize: "lg", maxWidth: "xl", ...mxAuto, ...muted }),
    { type: "container", s: { ...flexRow("12px"), justifyContent: "center" }, m: { flexDirection: "column", alignItems: "stretch" },
      children: [primaryButton("Démarrer gratuitement"), secondaryButton("Voir la démo")] },
  ], { ...flexCol("24px"), alignItems: "center" }),
], { anim: { ...fadeUp(), preset: "fade-in", trigger: "load" } });

const heroSplit = (): Spec => section("Hero", { backgroundColor: "zinc-50" }, [
  inner([
    { type: "container", s: flexCol("24px"), children: [
      heading("Le design et le code, enfin réunis", 1, { fontSize: "5xl", fontWeight: "bold", letterSpacing: "tight", lineHeight: "tight" }, { fontSize: "4xl" }),
      paragraph("Une plateforme pensée pour les équipes produit qui veulent itérer vite sans sacrifier la qualité.", { fontSize: "lg", ...muted }),
      { type: "container", s: flexRow("12px"), children: [primaryButton("Essayer"), secondaryButton("Contact")] },
    ] },
    image("Aperçu du produit", { borderRadius: "2xl", aspectRatio: "square", boxShadow: "xl" }),
  ], { ...grid("2", "48px"), alignItems: "center" }),
], { t: py("64px") });

/** A three.js scene (model/scene3d.ts): the element gets a WebGL canvas at runtime. */
const scene3d = (shape: string, color: string, s: Spec["s"] = {}): Spec => ({
  type: "container", name: "Scène 3D",
  props: { sceneShape: shape, sceneColor: color, sceneSpin: "1", role: "img", ariaLabel: "Objet 3D animé" },
  s: { height: "420px", borderRadius: "2xl", backgroundColor: "zinc-100", ...s },
  m: { height: "300px" },
});

const scene3dBlock = (): Spec => section("Scène 3D", {}, [
  inner([scene3d("torus", "#2563eb")]),
]);

const hero3d = (): Spec => section("Hero 3D", { backgroundColor: "zinc-950", color: "white" }, [
  inner([
    { type: "container", s: flexCol("24px"), children: [
      { type: "text", tag: "span", text: "Nouveau · En 3D", s: { display: "inline-block", width: "fit", borderRadius: "full", backgroundColor: "white/10", ...px("12px", "4px"), fontSize: "xs", fontWeight: "medium" } },
      heading("Donnez du relief à votre site", 1, { fontSize: "5xl", fontWeight: "bold", letterSpacing: "tight", lineHeight: "tight" }, { fontSize: "4xl" }),
      paragraph("Une scène three.js animée, que vos visiteurs peuvent faire tourner du bout du doigt.", { fontSize: "lg", color: "zinc-400" }),
      { type: "container", s: flexRow("12px"), children: [primaryButton("Commencer"), secondaryButton("En savoir plus")] },
    ] },
    scene3d("knot", "#7c3aed", { backgroundColor: "white/5" }),
  ], { ...grid("2", "48px"), alignItems: "center" }),
], { t: py("64px") });

// grid collapses on tablet: inner is the first child
function withResponsiveInner(spec: Spec, t: Spec["t"], m: Spec["m"]): Spec {
  const [first, ...rest] = spec.children ?? [];
  return { ...spec, children: first ? [{ ...first, ...(t ? { t } : {}), ...(m ? { m } : {}) }, ...rest] : [] };
}

const featureCard = (iconName: string, title: string, text: string, delay: number): Spec => ({
  type: "container", tag: "article", s: { ...flexCol("12px"), borderRadius: "2xl", borderWidth: "1px", borderColor: "zinc-200", ...pad("24px"), backgroundColor: "white" },
  anim: fadeUp(delay),
  children: [
    { type: "container", s: { ...flexRow("0px"), justifyContent: "center", width: "40px", height: "40px", borderRadius: "lg", backgroundColor: "zinc-100" }, children: [icon(iconName, { color: "primary" })] },
    heading(title, 3, { fontSize: "lg", fontWeight: "semibold" }),
    paragraph(text, { fontSize: "sm", lineHeight: "relaxed", ...muted }),
  ],
});

const sectionHeader = (eyebrow: string, title: string, text: string): Spec => ({
  type: "container", s: { ...flexCol("12px"), alignItems: "center", textAlign: "center", maxWidth: "2xl", ...mxAuto, marginBottom: "48px" },
  children: [
    { type: "text", tag: "span", text: eyebrow, s: { fontSize: "sm", fontWeight: "semibold", color: "primary" } },
    heading(title, 2, { fontSize: "4xl", fontWeight: "bold", letterSpacing: "tight" }, { fontSize: "3xl" }),
    paragraph(text, muted),
  ],
});

const features = (): Spec => section("Features", {}, [
  sectionHeader("Fonctionnalités", "Tout ce qu'il faut pour livrer", "Des outils pensés pour aller de l'idée à la production sans friction."),
  { type: "container", s: { ...grid("3", "24px"), maxWidth: "6xl", ...mxAuto }, t: { gridTemplateColumns: "2" }, m: { gridTemplateColumns: "1" }, children: [
    featureCard("Zap", "Rapide", "Un rendu instantané et un code optimisé dès la première ligne.", 0),
    featureCard("Code2", "Code réel", "Du React et du Tailwind lisibles, prêts à être versionnés.", 100),
    featureCard("ShieldCheck", "Fiable", "Chaque modification est validée, annulable et sauvegardée.", 200),
  ] },
]);

const pricingTier = (name: string, price: string, items: string[], featured = false): Spec => ({
  type: "container", tag: "article",
  s: {
    ...flexCol("20px"), borderRadius: "2xl", borderWidth: featured ? "2px" : "1px", borderColor: featured ? "primary" : "zinc-200",
    ...pad("32px"), backgroundColor: "white", ...(featured ? { boxShadow: "xl" } : {}),
  },
  children: [
    heading(name, 3, { fontSize: "lg", fontWeight: "semibold" }),
    { type: "container", s: { ...flexRow("4px"), alignItems: "baseline" }, children: [
      { type: "text", tag: "span", text: price, s: { fontSize: "4xl", fontWeight: "bold", letterSpacing: "tight" } },
      { type: "text", tag: "span", text: "/mois", s: { fontSize: "sm", ...muted } },
    ] },
    { type: "container", tag: "ul", s: flexCol("8px", { fontSize: "sm", color: "zinc-700" }), children: items.map((i) => ({ type: "text" as const, tag: "li", text: `✓ ${i}` })) },
    featured ? primaryButton("Choisir ce plan") : secondaryButton("Choisir ce plan"),
  ],
});

const pricing = (): Spec => section("Pricing", { backgroundColor: "zinc-50" }, [
  sectionHeader("Tarifs", "Un prix simple et transparent", "Commencez gratuitement, évoluez quand vous êtes prêt."),
  { type: "container", s: { ...grid("3", "24px"), maxWidth: "5xl", ...mxAuto, alignItems: "flex-start" }, t: { gridTemplateColumns: "1", maxWidth: "md" }, children: [
    pricingTier("Starter", "0 €", ["1 projet", "Export JSON", "Support communauté"]),
    pricingTier("Pro", "19 €", ["Projets illimités", "Export Next.js", "Domaines personnalisés"], true),
    pricingTier("Équipe", "49 €", ["Tout Pro", "Collaboration", "Support prioritaire"]),
  ] },
]);

const testimonial = (quote: string, author: string, role: string): Spec => ({
  type: "container", tag: "figure", s: { ...flexCol("16px"), borderRadius: "2xl", backgroundColor: "white", ...pad("24px"), borderWidth: "1px", borderColor: "zinc-200" },
  children: [
    icon("Quote", { color: "zinc-300", width: "24px", height: "24px" }),
    { type: "text", tag: "blockquote", text: quote, s: { fontSize: "base", lineHeight: "relaxed", color: "zinc-800" } },
    { type: "text", tag: "figcaption", text: `${author} — ${role}`, s: { fontSize: "sm", fontWeight: "medium", ...muted } },
  ],
});

const testimonials = (): Spec => section("Testimonials", {}, [
  sectionHeader("Témoignages", "Ils nous font confiance", "Des équipes de toutes tailles construisent leurs sites avec nous."),
  { type: "container", s: { ...grid("3", "24px"), maxWidth: "6xl", ...mxAuto }, t: { gridTemplateColumns: "1" }, children: [
    testimonial("Nous avons divisé par trois le temps de mise en ligne de nos landing pages.", "Camille D.", "Head of Growth"),
    testimonial("Le code généré est propre : nos développeurs le reprennent sans rien réécrire.", "Hugo M.", "CTO"),
    testimonial("Enfin un outil où design et code ne se contredisent jamais.", "Sarah L.", "Designer produit"),
  ] },
]);

const faqItem = (q: string, a: string): Spec => ({
  type: "container", s: { ...flexCol("8px"), ...py("20px"), borderBottomWidth: "1px", borderColor: "zinc-200" },
  children: [heading(q, 3, { fontSize: "base", fontWeight: "semibold" }), paragraph(a, { fontSize: "sm", lineHeight: "relaxed", ...muted })],
});

const faq = (): Spec => section("FAQ", {}, [
  inner([
    heading("Questions fréquentes", 2, { fontSize: "3xl", fontWeight: "bold", letterSpacing: "tight", marginBottom: "24px" }),
    faqItem("Puis-je exporter mon site ?", "Oui, en projet Next.js complet ou en JSON structuré."),
    faqItem("Le code est-il modifiable ?", "Oui. Le code généré est du React/Tailwind standard que vous pouvez éditer librement."),
    faqItem("Faut-il savoir coder ?", "Non. Tout se fait visuellement, le code est disponible quand vous en avez besoin."),
  ], { maxWidth: "3xl" }),
]);

const accordionItem = (q: string, a: string): Spec => {
  const id = `reponse-${uid()}`;
  return {
    type: "container", s: { borderBottomWidth: "1px", borderColor: "zinc-200" },
    children: [
      { type: "button", name: "Question", props: { clickAction: "toggle", clickTarget: id },
        s: { ...flexRow("16px"), justifyContent: "space-between", width: "full", ...py("20px"), textAlign: "left", fontWeight: "semibold", cursor: "pointer" },
        children: [{ type: "text", tag: "span", text: q }, icon("ChevronDown", { color: "zinc-500", flex: "none" })] },
      { type: "text", tag: "p", name: "Réponse", text: a, props: { elementId: id, hidden: "true" },
        s: { paddingBottom: "20px", fontSize: "sm", lineHeight: "relaxed", ...muted } },
    ],
  };
};

const accordion = (): Spec => section("Accordéon", {}, [
  inner([
    heading("Questions fréquentes", 2, { fontSize: "3xl", fontWeight: "bold", letterSpacing: "tight", marginBottom: "16px" }),
    accordionItem("Puis-je exporter mon site ?", "Oui : React, Vue, Svelte, Astro, HTML… ou en JSON structuré."),
    accordionItem("Le code est-il modifiable ?", "Oui. Le code généré est standard et lisible, vous pouvez l'éditer librement."),
    accordionItem("Faut-il savoir coder ?", "Non. Tout se fait visuellement, le code est disponible quand vous en avez besoin."),
  ], { maxWidth: "3xl" }),
]);

const tabs = (): Spec => {
  const key = uid();
  const items = [
    ["Design", "Composez vos pages visuellement : blocs, styles, tailles d'écran et animations."],
    ["Code", "Le code React + Tailwind est synchronisé avec le design, dans les deux sens."],
    ["Export", "Téléchargez un projet prêt à lancer dans le langage de votre choix."],
  ] as const;
  const tabButton = (label: string, i: number): Spec => ({
    type: "button", text: label, props: { clickAction: "tab", clickTarget: `onglet-${key}-${i + 1}` },
    s: { borderRadius: "lg", ...px("16px", "8px"), fontSize: "sm", fontWeight: "medium", backgroundColor: "white", cursor: "pointer" },
    hover: { backgroundColor: "zinc-50" },
  });
  const panel = ([title, text]: readonly [string, string], i: number): Spec => ({
    type: "container", name: `Panneau ${title}`, props: { elementId: `onglet-${key}-${i + 1}`, role: "tabpanel", ...(i ? { hidden: "true" } : {}) },
    s: { ...flexCol("8px"), ...pad("24px"), borderRadius: "xl", borderWidth: "1px", borderColor: "zinc-200", backgroundColor: "white" },
    children: [heading(title, 3, { fontSize: "xl", fontWeight: "semibold" }), paragraph(text, muted)],
  });
  return section("Onglets", { backgroundColor: "zinc-50" }, [
    inner([
      heading("Tout en un seul outil", 2, { fontSize: "3xl", fontWeight: "bold", letterSpacing: "tight" }),
      { type: "container", name: "Onglets", props: { role: "tablist" }, s: { ...flexRow("8px"), flexWrap: "wrap" }, children: items.map((it, i) => tabButton(it[0], i)) },
      { type: "container", name: "Panneaux", children: items.map(panel) },
    ], { ...flexCol("20px"), maxWidth: "3xl" }),
  ]);
};

const field = (label: string, name: string, type: string, placeholder: string): Spec => ({
  type: "container", s: flexCol("6px"),
  children: [
    { type: "label", text: label, props: { htmlFor: name }, s: { fontSize: "sm", fontWeight: "medium" } },
    { type: "input", props: { inputType: type, name, placeholder, elementId: name },
      s: { borderRadius: "lg", borderWidth: "1px", borderColor: "zinc-300", ...px("12px", "8px"), fontSize: "sm" } },
  ],
});

const contact = (): Spec => section("Contact", { backgroundColor: "zinc-50" }, [
  inner([
    heading("Parlons de votre projet", 2, { fontSize: "3xl", fontWeight: "bold", letterSpacing: "tight" }),
    paragraph("Réponse sous 24 h ouvrées.", muted),
    { type: "form", s: { ...flexCol("16px"), marginTop: "16px" }, children: [
      { type: "container", s: grid("2", "16px"), m: { gridTemplateColumns: "1" }, children: [field("Nom", "name", "text", "Jane Doe"), field("Email", "email", "email", "jane@exemple.com")] },
      { type: "container", s: flexCol("6px"), children: [
        { type: "label", text: "Message", props: { htmlFor: "message" }, s: { fontSize: "sm", fontWeight: "medium" } },
        { type: "textarea", props: { name: "message", rows: "5", placeholder: "Votre message…", elementId: "message" },
          s: { borderRadius: "lg", borderWidth: "1px", borderColor: "zinc-300", ...px("12px", "8px"), fontSize: "sm" } },
      ] },
      { type: "button", text: "Envoyer", props: { buttonType: "submit" },
        s: { borderRadius: "lg", backgroundColor: "primary", color: "primary-foreground", ...px("20px", "12px"), fontWeight: "semibold", cursor: "pointer" }, hover: { opacity: "90" } },
    ] },
  ], { ...flexCol("8px"), maxWidth: "xl" }),
]);

const newsletter = (): Spec => section("Newsletter", {}, [
  inner([
    heading("Restez informé", 2, { fontSize: "2xl", fontWeight: "bold", color: "white" }),
    paragraph("Une lettre par mois, rien de plus.", { color: "zinc-400" }),
    { type: "form", s: { ...flexRow("8px"), width: "full", maxWidth: "md" }, m: { flexDirection: "column", alignItems: "stretch" }, children: [
      { type: "input", props: { inputType: "email", name: "email", placeholder: "vous@exemple.com", required: "true" },
        s: { flex: "1", borderRadius: "lg", backgroundColor: "white/10", color: "white", ...px("12px", "10px"), fontSize: "sm" } },
      { type: "button", text: "S'inscrire", props: { buttonType: "submit" },
        s: { borderRadius: "lg", backgroundColor: "white", color: "zinc-900", ...px("16px", "10px"), fontSize: "sm", fontWeight: "semibold", cursor: "pointer" } },
    ] },
  ], { ...flexCol("12px"), alignItems: "center", textAlign: "center", borderRadius: "3xl", backgroundColor: "zinc-900", ...pad("48px") }),
]);

const footer = (): Spec => ({
  type: "container", tag: "footer", name: "Footer", s: { borderTopWidth: "1px", borderColor: "zinc-200", ...px("24px", "48px") },
  children: [{
    type: "container", s: { ...flexRow("24px"), justifyContent: "space-between", maxWidth: "6xl", ...mxAuto }, m: { flexDirection: "column", alignItems: "flex-start" },
    children: [
      { type: "text", tag: "p", text: "© 2026 Marque. Tous droits réservés.", s: { fontSize: "sm", ...muted } },
      { type: "container", s: flexRow("16px", { color: "zinc-500" }), children: [icon("Github"), icon("Twitter"), icon("Linkedin")] },
    ],
  }],
});

const gallery = (): Spec => section("Gallery", {}, [
  inner([
    heading("Galerie", 2, { fontSize: "3xl", fontWeight: "bold", marginBottom: "32px" }),
    { type: "container", s: grid("3", "16px"), t: { gridTemplateColumns: "2" }, m: { gridTemplateColumns: "1" },
      children: Array.from({ length: 6 }, (_, i) => image(`Image ${i + 1}`, { borderRadius: "xl", aspectRatio: "square" })) },
  ]),
]);

const blogCard = (title: string, date: string): Spec => ({
  type: "container", tag: "article", s: { ...flexCol("12px") }, children: [
    image(title, { borderRadius: "xl", aspectRatio: "video" }),
    { type: "text", tag: "span", text: date, s: { fontSize: "xs", fontWeight: "medium", color: "zinc-500", textTransform: "uppercase", letterSpacing: "wide" } },
    heading(title, 3, { fontSize: "lg", fontWeight: "semibold", lineHeight: "snug" }),
    { type: "link", text: "Lire l'article →", props: { href: "#" }, s: { fontSize: "sm", fontWeight: "medium", color: "primary" } },
  ],
});

const blog = (): Spec => section("Blog", {}, [
  inner([
    heading("Derniers articles", 2, { fontSize: "3xl", fontWeight: "bold", marginBottom: "32px" }),
    { type: "container", s: grid("3", "32px"), t: { gridTemplateColumns: "2" }, m: { gridTemplateColumns: "1" }, children: [
      blogCard("Concevoir un design system durable", "12 mars 2026"),
      blogCard("Tailwind v4 : ce qui change vraiment", "28 février 2026"),
      blogCard("Du prototype à la production en un jour", "9 février 2026"),
    ] },
  ]),
]);

const productCard = (name: string, price: string): Spec => ({
  type: "container", tag: "article", s: { ...flexCol("12px"), borderRadius: "2xl", borderWidth: "1px", borderColor: "zinc-200", ...pad("16px") },
  hover: { boxShadow: "lg" },
  children: [
    image(name, { borderRadius: "xl", aspectRatio: "square", backgroundColor: "zinc-100" }),
    { type: "container", s: { ...flexRow("8px"), justifyContent: "space-between" }, children: [
      heading(name, 3, { fontSize: "base", fontWeight: "semibold" }),
      { type: "text", tag: "span", text: price, s: { fontWeight: "semibold" } },
    ] },
    { type: "button", text: "Ajouter au panier", s: { borderRadius: "lg", backgroundColor: "zinc-900", color: "white", ...px("16px", "10px"), fontSize: "sm", fontWeight: "medium", cursor: "pointer" }, hover: { backgroundColor: "zinc-700" } },
  ],
});

const products = (): Spec => section("Products", {}, [
  inner([
    heading("Nos produits", 2, { fontSize: "3xl", fontWeight: "bold", marginBottom: "32px" }),
    { type: "container", s: grid("4", "24px"), t: { gridTemplateColumns: "2" }, m: { gridTemplateColumns: "1" }, children: [
      productCard("Lampe Aura", "89 €"), productCard("Chaise Nord", "149 €"), productCard("Vase Dune", "39 €"), productCard("Tapis Lin", "120 €"),
    ] },
  ]),
]);

const cta = (): Spec => section("CTA", {}, [
  inner([
    heading("Prêt à vous lancer ?", 2, { fontSize: "4xl", fontWeight: "bold", letterSpacing: "tight", color: "white" }, { fontSize: "3xl" }),
    paragraph("Créez votre premier site en quelques minutes.", { color: "white/80", fontSize: "lg" }),
    primaryButton("Commencer maintenant", { backgroundColor: "white", color: "zinc-900" }),
  ], { ...flexCol("20px"), alignItems: "center", textAlign: "center", borderRadius: "3xl", gradientDirection: "to-br", gradientFrom: "primary", gradientTo: "violet-600", ...pad("64px") }),
]);

const blocks: TemplateEntry[] = [
  { id: "navbar", label: "Barre de navigation", category: "navigation", description: "Logo, liens et appel à l'action", create: () => build(navbar()) },
  { id: "hero-centered", label: "Hero", variant: "Centré", category: "hero", description: "Titre centré et deux boutons", create: () => build(heroCentered()) },
  { id: "hero-split", label: "Hero", variant: "Deux colonnes", category: "hero", description: "Texte à gauche, image à droite",
    create: () => build(withResponsiveInner(heroSplit(), { gridTemplateColumns: "1" }, undefined)) },
  { id: "hero-3d", label: "Hero", variant: "3D", category: "hero", description: "Titre et objet 3D animé (three.js)",
    create: () => build(withResponsiveInner(hero3d(), { gridTemplateColumns: "1" }, undefined)) },
  { id: "scene-3d", label: "Scène 3D", category: "content", description: "Objet 3D animé et orientable (three.js)", create: () => build(scene3dBlock()) },
  { id: "features", label: "Grille d'atouts", category: "content", description: "Trois cartes de fonctionnalités", create: () => build(features()) },
  { id: "pricing", label: "Tarifs", category: "commerce", description: "Trois offres, une mise en avant", create: () => build(pricing()) },
  { id: "testimonials", label: "Témoignages", category: "content", description: "Trois citations", create: () => build(testimonials()) },
  { id: "faq", label: "FAQ", category: "content", description: "Questions & réponses", create: () => build(faq()) },
  { id: "accordion", label: "Accordéon", category: "content", description: "Questions qui s'ouvrent au clic", create: () => build(accordion()) },
  { id: "tabs", label: "Onglets", category: "content", description: "Panneaux qui changent au clic", create: () => build(tabs()) },
  { id: "contact", label: "Formulaire de contact", category: "forms", description: "Nom, e-mail, message", create: () => build(contact()) },
  { id: "newsletter", label: "Newsletter", category: "forms", description: "Bandeau d'inscription e-mail", create: () => build(newsletter()) },
  { id: "gallery", label: "Galerie", category: "content", description: "Grille d'images responsive", create: () => build(gallery()) },
  { id: "blog", label: "Articles de blog", category: "content", description: "Trois cartes d'articles", create: () => build(blog()) },
  { id: "products", label: "Produits", category: "commerce", description: "Quatre cartes produits", create: () => build(products()) },
  { id: "cta", label: "Appel à l'action", category: "content", description: "Bandeau dégradé", create: () => build(cta()) },
  { id: "footer", label: "Pied de page", category: "footer", description: "Copyright et réseaux sociaux", create: () => build(footer()) },
];

export const TEMPLATES: TemplateEntry[] = [...basics, ...blocks];

export function getTemplate(id: string): TemplateEntry | undefined {
  return TEMPLATES.find((t) => t.id === id);
}

// ------------------------------------------------------------- page presets

export interface PagePreset {
  id: string;
  label: string;
  description: string;
  /** Template ids stacked from top to bottom. */
  blocks: string[];
}

/** Starting points for a new page: a stack of ready-made blocks, fully editable afterwards. */
export const PAGE_PRESETS: PagePreset[] = [
  { id: "blank", label: "Page vide", description: "Partir de zéro", blocks: [] },
  { id: "landing", label: "Landing", description: "Navigation, hero, atouts, appel à l'action", blocks: ["navbar", "hero-centered", "features", "cta", "footer"] },
  { id: "about", label: "À propos", description: "Présentation, témoignages", blocks: ["navbar", "hero-split", "testimonials", "footer"] },
  { id: "pricing", label: "Tarifs", description: "Offres et questions fréquentes", blocks: ["navbar", "pricing", "faq", "footer"] },
  { id: "blog", label: "Blog", description: "Articles et newsletter", blocks: ["navbar", "blog", "newsletter", "footer"] },
  { id: "shop", label: "Boutique", description: "Produits et galerie", blocks: ["navbar", "products", "gallery", "footer"] },
  { id: "contact", label: "Contact", description: "Formulaire de contact", blocks: ["navbar", "contact", "footer"] },
];

/** Append a preset's blocks to a page root (in order). */
export function applyPagePreset(page: import("../model/schema").Page, presetId: string): void {
  const preset = PAGE_PRESETS.find((p) => p.id === presetId);
  if (!preset) throw new Error(`Modèle de page inconnu : ${presetId}`);
  for (const id of preset.blocks) {
    const t = getTemplate(id);
    if (!t) continue;
    const root = page.nodes[page.rootId]!;
    insertFragment(page, page.rootId, root.children.length, t.create());
  }
}
