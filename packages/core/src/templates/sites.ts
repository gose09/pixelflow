/**
 * Complete site templates: a theme (colours, font), several pages made of
 * ready-made blocks, and texts adapted to the kind of site. A new project can
 * start from one of them; everything stays editable afterwards.
 */
import { createNode, createPage } from "../model/factory";
import { deepClone, insertFragment } from "../model/operations";
import type { Page, Project } from "../model/schema";
import { getTemplate } from "./library";

export interface SiteTemplatePage {
  name: string;
  /** Route; the first page is the home page ("/"). */
  path: string;
  blocks: string[];
  /** Shown in the navigation bar (default true). */
  nav?: boolean;
}

export interface SiteTemplate {
  id: string;
  label: string;
  description: string;
  /** Colours of the gallery card. */
  preview: { background: string; accent: string; serif?: boolean };
  colors: Record<string, string>;
  fonts?: Record<string, string>;
  pages: SiteTemplatePage[];
  /** Default text of a block ⟶ text of this template (every occurrence). */
  texts: Record<string, string>;
}

const SERIF = "ui-serif, Georgia, Cambria, 'Times New Roman', serif";

export const SITE_TEMPLATES: SiteTemplate[] = [
  {
    id: "saas",
    label: "Startup / SaaS",
    description: "Accueil produit, tarifs, questions et contact",
    preview: { background: "#eef3ff", accent: "#2563eb" },
    colors: { primary: "#2563eb", "primary-foreground": "#ffffff", surface: "#f8fafc" },
    pages: [
      { name: "Accueil", path: "/", blocks: ["navbar", "hero-centered", "features", "tabs", "testimonials", "cta", "footer"] },
      { name: "Tarifs", path: "/tarifs", blocks: ["navbar", "pricing", "accordion", "footer"] },
      { name: "Blog", path: "/blog", blocks: ["navbar", "blog", "newsletter", "footer"] },
      { name: "Contact", path: "/contact", blocks: ["navbar", "contact", "footer"] },
    ],
    texts: {
      Marque: "Nova",
      "© 2026 Marque. Tous droits réservés.": "© 2026 Nova. Tous droits réservés.",
      "Nouveau · Version 2.0": "Nouveau · Rapports automatiques",
      "Créez des sites remarquables, sans compromis": "Pilotez votre activité en temps réel",
      "Concevez visuellement, obtenez un code React propre et livrez plus vite que jamais.": "Nova rassemble vos ventes, vos clients et vos indicateurs dans un seul tableau de bord clair.",
      "Démarrer gratuitement": "Essai gratuit 14 jours",
    },
  },
  {
    id: "restaurant",
    label: "Restaurant",
    description: "Carte, galerie, avis et réservation",
    preview: { background: "#fbf4ea", accent: "#b45309", serif: true },
    colors: { primary: "#b45309", "primary-foreground": "#ffffff", surface: "#fbf7f1" },
    fonts: { sans: SERIF },
    pages: [
      { name: "Accueil", path: "/", blocks: ["navbar", "hero-split", "features", "gallery", "testimonials", "footer"] },
      { name: "La carte", path: "/carte", blocks: ["navbar", "products", "accordion", "footer"] },
      { name: "Réserver", path: "/reserver", blocks: ["navbar", "contact", "footer"] },
    ],
    texts: {
      Marque: "Le Bistrot",
      "© 2026 Marque. Tous droits réservés.": "© 2026 Le Bistrot · 12 rue des Halles, Lyon",
      Commencer: "Réserver",
      "Le design et le code, enfin réunis": "Une cuisine de saison, faite maison",
      "Une plateforme pensée pour les équipes produit qui veulent itérer vite sans sacrifier la qualité.": "Des produits du marché, une carte qui change chaque semaine et une table pour chaque occasion.",
      Essayer: "Réserver une table",
      Contact: "Voir la carte",
      "Aperçu du produit": "Salle du restaurant",
      "Fonctionnalités": "Notre maison",
      "Tout ce qu'il faut pour livrer": "Le goût du vrai",
      "Des outils pensés pour aller de l'idée à la production sans friction.": "Du producteur à l'assiette, sans détour.",
      Rapide: "Produits locaux",
      "Un rendu instantané et un code optimisé dès la première ligne.": "Légumes, viandes et fromages de producteurs à moins de 100 km.",
      "Code réel": "Fait maison",
      "Du React et du Tailwind lisibles, prêts à être versionnés.": "Tout est préparé sur place, du pain aux desserts.",
      Fiable: "Vins nature",
      "Chaque modification est validée, annulable et sauvegardée.": "Une cave de vignerons indépendants, au verre ou en bouteille.",
      "Galerie": "En images",
      "Témoignages": "Avis",
      "Ils nous font confiance": "Ce qu'en disent nos clients",
      "Des équipes de toutes tailles construisent leurs sites avec nous.": "Merci pour vos retours, ils nous font avancer.",
      "Nous avons divisé par trois le temps de mise en ligne de nos landing pages.": "La meilleure blanquette de la ville, et un accueil adorable.",
      "Camille D. — Head of Growth": "Camille D. — habituée",
      "Le code généré est propre : nos développeurs le reprennent sans rien réécrire.": "Une carte courte, de saison, et tout est délicieux.",
      "Hugo M. — CTO": "Hugo M. — de passage à Lyon",
      "Enfin un outil où design et code ne se contredisent jamais.": "Les desserts valent le détour à eux seuls.",
      "Sarah L. — Designer produit": "Sarah L. — gourmande",
      "Nos produits": "La carte de la semaine",
      "Lampe Aura": "Œuf parfait, crème de cèpes",
      "89 €": "12 €",
      "Chaise Nord": "Blanquette de veau",
      "149 €": "24 €",
      "Vase Dune": "Truite, beurre blanc",
      "39 €": "22 €",
      "Tapis Lin": "Tarte aux pralines",
      "120 €": "9 €",
      "Ajouter au panier": "Plat du moment",
      "Questions fréquentes": "Infos pratiques",
      "Puis-je exporter mon site ?": "Quels sont vos horaires ?",
      "Oui : React, Vue, Svelte, Astro, HTML… ou en JSON structuré.": "Du mardi au samedi, de 12 h à 14 h et de 19 h à 22 h 30.",
      "Le code est-il modifiable ?": "Avez-vous des plats végétariens ?",
      "Oui. Le code généré est standard et lisible, vous pouvez l'éditer librement.": "Oui, chaque semaine au moins une entrée et un plat.",
      "Faut-il savoir coder ?": "Peut-on privatiser la salle ?",
      "Non. Tout se fait visuellement, le code est disponible quand vous en avez besoin.": "Oui, jusqu'à 40 personnes, sur demande.",
      "Parlons de votre projet": "Réserver une table",
      "Réponse sous 24 h ouvrées.": "Nous confirmons chaque réservation par e-mail.",
      "Votre message…": "Date, heure, nombre de personnes…",
      Envoyer: "Réserver",
    },
  },
  {
    id: "portfolio",
    label: "Portfolio",
    description: "Présentation, projets, avis clients et contact",
    preview: { background: "#f4f4f5", accent: "#18181b" },
    colors: { primary: "#18181b", "primary-foreground": "#ffffff", surface: "#fafafa" },
    pages: [
      { name: "Accueil", path: "/", blocks: ["navbar", "hero-centered", "gallery", "testimonials", "cta", "footer"] },
      { name: "Projets", path: "/projets", blocks: ["navbar", "blog", "footer"] },
      { name: "Contact", path: "/contact", blocks: ["navbar", "contact", "footer"] },
    ],
    texts: {
      Marque: "Alex Martin",
      "© 2026 Marque. Tous droits réservés.": "© 2026 Alex Martin · Designer indépendant",
      Commencer: "Me contacter",
      "Nouveau · Version 2.0": "Disponible à partir de janvier",
      "Créez des sites remarquables, sans compromis": "Designer produit & identité visuelle",
      "Concevez visuellement, obtenez un code React propre et livrez plus vite que jamais.": "J'aide les marques à créer des interfaces simples, belles et efficaces.",
      "Démarrer gratuitement": "Voir mes projets",
      "Voir la démo": "Télécharger mon CV",
      "Galerie": "Sélection de travaux",
      "Témoignages": "Clients",
      "Ils nous font confiance": "Ils m'ont fait confiance",
      "Des équipes de toutes tailles construisent leurs sites avec nous.": "Startups, agences et marques établies.",
      "Derniers articles": "Projets récents",
      "Concevoir un design system durable": "Refonte de l'application Nova",
      "Tailwind v4 : ce qui change vraiment": "Identité visuelle du Bistrot",
      "Du prototype à la production en un jour": "Site e-commerce Maison Lumen",
      "Lire l'article →": "Voir l'étude de cas →",
      "Prêt à vous lancer ?": "Un projet en tête ?",
      "Créez votre premier site en quelques minutes.": "Parlons-en autour d'un café, même virtuel.",
      "Commencer maintenant": "Écrire un message",
    },
  },
  {
    id: "boutique",
    label: "Boutique",
    description: "Produits, collections, newsletter et FAQ",
    preview: { background: "#ecf7f5", accent: "#0f766e" },
    colors: { primary: "#0f766e", "primary-foreground": "#ffffff", surface: "#f5faf9" },
    pages: [
      { name: "Accueil", path: "/", blocks: ["navbar", "hero-split", "products", "testimonials", "newsletter", "footer"] },
      { name: "Boutique", path: "/boutique", blocks: ["navbar", "products", "gallery", "footer"] },
      { name: "Aide", path: "/aide", blocks: ["navbar", "accordion", "contact", "footer"] },
    ],
    texts: {
      Marque: "Maison Lumen",
      "© 2026 Marque. Tous droits réservés.": "© 2026 Maison Lumen · Livraison offerte dès 60 €",
      Commencer: "Panier",
      "Le design et le code, enfin réunis": "Des objets simples pour une maison lumineuse",
      "Une plateforme pensée pour les équipes produit qui veulent itérer vite sans sacrifier la qualité.": "Fabriqués en petites séries par des artisans européens.",
      Essayer: "Découvrir la collection",
      Contact: "Nos artisans",
      "Aperçu du produit": "Salon décoré avec nos objets",
      "Questions fréquentes": "Questions fréquentes",
      "Puis-je exporter mon site ?": "Quels sont les délais de livraison ?",
      "Oui : React, Vue, Svelte, Astro, HTML… ou en JSON structuré.": "2 à 4 jours ouvrés en France, 5 à 7 jours en Europe.",
      "Le code est-il modifiable ?": "Puis-je retourner un article ?",
      "Oui. Le code généré est standard et lisible, vous pouvez l'éditer librement.": "Oui, sous 30 jours, le retour est gratuit.",
      "Faut-il savoir coder ?": "Les objets sont-ils fragiles ?",
      "Non. Tout se fait visuellement, le code est disponible quand vous en avez besoin.": "Chaque colis est emballé à la main, sans plastique.",
      "Parlons de votre projet": "Une question ?",
    },
  },
  {
    id: "evenement",
    label: "Événement",
    description: "Programme en onglets, billets et infos pratiques",
    preview: { background: "#f3efff", accent: "#7c3aed" },
    colors: { primary: "#7c3aed", "primary-foreground": "#ffffff", surface: "#faf8ff" },
    pages: [
      { name: "Accueil", path: "/", blocks: ["navbar", "hero-centered", "tabs", "testimonials", "pricing", "accordion", "footer"] },
      { name: "Inscription", path: "/inscription", blocks: ["navbar", "contact", "footer"] },
    ],
    texts: {
      Marque: "Web Days",
      "© 2026 Marque. Tous droits réservés.": "© 2026 Web Days · 14 et 15 mai, Nantes",
      Commencer: "Billetterie",
      "Nouveau · Version 2.0": "14 et 15 mai 2026 · Nantes",
      "Créez des sites remarquables, sans compromis": "Deux jours pour construire le web de demain",
      "Concevez visuellement, obtenez un code React propre et livrez plus vite que jamais.": "30 conférences, 12 ateliers et 800 passionnés de design et de développement.",
      "Démarrer gratuitement": "Prendre mon billet",
      "Voir la démo": "Voir le programme",
      "Tout en un seul outil": "Programme",
      Design: "Jour 1",
      Code: "Jour 2",
      Export: "Ateliers",
      "Composez vos pages visuellement : blocs, styles, tailles d'écran et animations.": "Design systems, accessibilité et typographie : les conférences de la première journée.",
      "Le code React + Tailwind est synchronisé avec le design, dans les deux sens.": "Performance, frameworks et IA : la deuxième journée est dédiée au code.",
      "Téléchargez un projet prêt à lancer dans le langage de votre choix.": "Douze ateliers pratiques de deux heures, en petits groupes.",
      "Témoignages": "Éditions précédentes",
      "Ils nous font confiance": "Ils y étaient",
      "Tarifs": "Billets",
      "Un prix simple et transparent": "Choisissez votre billet",
      "Commencez gratuitement, évoluez quand vous êtes prêt.": "Tarif réduit pour les étudiants et les demandeurs d'emploi.",
      Starter: "Étudiant",
      "0 €": "39 €",
      Pro: "Deux jours",
      "19 €": "249 €",
      "Équipe": "Groupe (5 personnes)",
      "49 €": "990 €",
      "/mois": "",
      "Choisir ce plan": "Réserver",
      "Puis-je exporter mon site ?": "Où se déroule l'événement ?",
      "Oui : React, Vue, Svelte, Astro, HTML… ou en JSON structuré.": "À la Cité des Congrès de Nantes, à 5 minutes de la gare.",
      "Le code est-il modifiable ?": "Les conférences sont-elles filmées ?",
      "Oui. Le code généré est standard et lisible, vous pouvez l'éditer librement.": "Oui, les vidéos sont envoyées aux participants un mois après.",
      "Faut-il savoir coder ?": "Le repas est-il compris ?",
      "Non. Tout se fait visuellement, le code est disponible quand vous en avez besoin.": "Oui, déjeuners et pauses sont inclus dans tous les billets.",
      "Parlons de votre projet": "Inscription",
      "Réponse sous 24 h ouvrées.": "Vous recevrez votre billet par e-mail.",
    },
  },
];

export function getSiteTemplate(id: string): SiteTemplate | undefined {
  return SITE_TEMPLATES.find((t) => t.id === id);
}

/** Replace the static links of a navigation bar with links to the template's pages. */
/**
 * Point the navbar's link lists (desktop row and mobile menu) at the template's
 * pages, keeping the style of the block's own links.
 */
function linkNavbar(page: Page, rootId: string, pages: SiteTemplatePage[]) {
  const lists = Object.values(page.nodes).filter((n) => n.tag === "ul" && isInside(page, n.id, rootId));
  for (const list of lists) {
    const firstLi = page.nodes[list.children[0] ?? ""];
    const model = firstLi && page.nodes[firstLi.children[0] ?? ""];
    for (const id of list.children) removeSubtree(page, id);
    list.children = pages.filter((p) => p.nav !== false && p.path !== "/").map((p) => {
      const link = createNode("link", {
        props: { href: p.path, text: p.name },
        style: deepClone(model?.style ?? {}),
        responsive: deepClone(model?.responsive ?? {}),
        hover: deepClone(model?.hover ?? { color: "primary" }),
      });
      const li = createNode("container", { tag: "li", children: [link.id] });
      page.nodes[link.id] = link;
      page.nodes[li.id] = li;
      return li.id;
    });
  }
}

function removeSubtree(page: Page, id: string) {
  for (const c of page.nodes[id]?.children ?? []) removeSubtree(page, c);
  delete page.nodes[id];
}

function isInside(page: Page, id: string, ancestor: string): boolean {
  const stack = [ancestor];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === id) return true;
    stack.push(...(page.nodes[cur]?.children ?? []));
  }
  return false;
}

/** A new project made from a site template. */
export function createProjectFromTemplate(name: string, templateId: string, base: Project): Project {
  const t = getSiteTemplate(templateId);
  if (!t) throw new Error(`Modèle de site inconnu : ${templateId}`);
  const project: Project = {
    ...base,
    name,
    tokens: { colors: { ...t.colors }, fonts: { ...(t.fonts ?? {}) } },
    pages: [],
  };
  for (const [i, spec] of t.pages.entries()) {
    const page = createPage(spec.name, spec.path, i === 0);
    page.seo.title = i === 0 ? name : `${spec.name} · ${name}`;
    for (const blockId of spec.blocks) {
      const block = getTemplate(blockId);
      if (!block) continue;
      const root = page.nodes[page.rootId]!;
      const id = insertFragment(page, page.rootId, root.children.length, block.create());
      if (blockId === "navbar") linkNavbar(page, id, t.pages);
    }
    for (const node of Object.values(page.nodes)) {
      for (const key of ["text", "alt", "placeholder"] as const) {
        const v = node.props[key];
        if (v !== undefined && Object.hasOwn(t.texts, v)) node.props[key] = t.texts[v]!;
      }
    }
    project.pages.push(page);
  }
  return project;
}
