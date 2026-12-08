# Format JSON StudioFlow (version 1)

Export : bouton **Export → JSON** dans l'éditeur, `GET /api/projects/<id>/export?format=json`, ou
l'outil MCP `export_project` (`format: "json"`). Import : tableau de bord → **Import JSON**.

La source de vérité du format est le schéma Zod `packages/core/src/model/schema.ts`.
Tout document importé est **validé et migré** (`loadProject`) : un fichier invalide est refusé
avec la liste des erreurs, jamais chargé partiellement.

## Enveloppe

```json
{
  "$schema": "https://studioflow.dev/schema/project-v1.json",
  "format": "studioflow.project",
  "formatVersion": 1,
  "generator": "StudioFlow 0.1.0",
  "exportedAt": "2026-12-07T10:00:00.000Z",
  "project": { "...": "voir ci-dessous" }
}
```

Un objet `project` nu (sans enveloppe) est aussi accepté à l'import.

## Project

| Champ | Type | Description |
| --- | --- | --- |
| `schemaVersion` | `1` | Version du modèle (migrations dans `model/migrate.ts`) |
| `id` | id | `[A-Za-z0-9_-]{1,64}` |
| `name` | string (1–120) | |
| `createdAt`, `updatedAt` | ISO 8601 | `updatedAt` sert au contrôle de concurrence |
| `settings.lang` | `fr`, `en-US`… | Attribut `lang` du site exporté |
| `settings.library` | `true` (facultatif) | Le projet partage ses composants avec les autres projets |
| `breakpoints` | Breakpoint[] (≤ 8) | Voir ci-dessous |
| `tokens.colors` | `{ nom: valeur }` | Nom `[a-z][a-z0-9-]*` ; valeur CSS (`#2563eb`) ⇒ classes `bg-nom`, `text-nom`… |
| `tokens.fonts` | `{ nom: famille }` | ⇒ `font-nom` |
| `assets` | Asset[] | |
| `components` | CustomComponent[] | Composants liés : arbre maître, variantes et, pour un composant venu d'une bibliothèque, `source: { projectId, componentId, hash }` (empreinte du contenu à la dernière synchronisation) |
| `animations` | AnimationDef[] (≤ 200, facultatif) | Timelines d'animation du projet (voir ci-dessous) |
| `pages` | Page[] (1–100) | Exactement une page `isHome`, routes uniques |

### Breakpoint (desktop-first)

```json
{ "id": "mobile", "label": "Mobile", "below": 768, "previewWidth": 375 }
```

Les styles du breakpoint s'appliquent quand la largeur est **strictement inférieure** à `below`
(`max-md:` pour 768, `max-lg:` pour 1024, `max-[Npx]:` sinon).

### Page

| Champ | Description |
| --- | --- |
| `id`, `name` | |
| `path` | Route : `/`, `/about`, `/blog/post-1` |
| `isHome` | Page d'accueil (servie sur `/` à l'export) |
| `seo` | `title`, `description`, `ogTitle?`, `ogDescription?`, `ogImage?` |
| `rootId` | Id du nœud racine (`<main>`) |
| `nodes` | Dictionnaire normalisé `id → Node` |
| `codeOverride?` | `{ code, reason }` : code utilisateur hors périmètre, conservé tel quel et utilisé à l'export |

### Node

```json
{
  "id": "n_hero_title",
  "type": "heading",
  "tag": "h1",
  "name": "Titre",
  "props": { "text": "Créez des sites remarquables" },
  "style": { "fontSize": "6xl", "fontWeight": "bold", "color": "primary", "marginBottom": "24px" },
  "responsive": { "mobile": { "fontSize": "4xl" } },
  "hover": {},
  "animation": { "preset": "fade-in", "trigger": "load", "duration": 600, "easing": "ease-out", "delay": 0 },
  "extraClasses": ["focus:outline-none"],
  "children": [],
  "editor": { "hidden": false, "locked": false }
}
```

| Champ | Description |
| --- | --- |
| `type` | `container heading text button link image video icon divider spacer form input textarea label` |
| `tag` | Balise HTML pour `container` (`section`, `nav`…), `heading` (`h1`–`h6`), `text` (`p`, `span`…) |
| `props` | Chaînes : `text`, `href`, `target`, `src`, `alt`, `icon`, `placeholder`… (selon le type) |
| `style` | `StyleKey → valeur` : **token Tailwind** (`lg`, `blue-600`, `primary`, `1/2`) ou **valeur CSS brute** (`37px`, `#ff0000`). Les espacements sont normalisés en px |
| `responsive` | `idBreakpoint → Style` : surcharges partielles |
| `hover` | Style à l'état survol (`hover:`) |
| `animation?` | `preset` : nom d'un effet intégré (`fade-in`, `slide-up`, `pop`, `float`, `spin`…) ou d'une timeline du projet ; `trigger` : `load` (chargement), `scroll` (apparition), `scrub` (suit le scroll), `hover` (survol) ; `duration`/`delay` en ms ; `easing` ∈ `linear ease ease-in ease-out ease-in-out back-out back-in-out expo-out expo-in-out` ; `iterations?` (0 = infini, absent = 1) ; `direction?` ∈ `normal reverse alternate alternate-reverse` |
| `extraClasses` | Classes Tailwind préservées, non éditables visuellement |
| `editor` | Métadonnées d'édition, sans effet sur l'export |

Les clés de style supportées sont listées dans `STYLE_KEYS` (layout, taille, espacement,
typographie, fond/dégradé, bordure, effets, transitions, transformations).

### AnimationDef (timeline)

```json
{ "id": "anim_x", "name": "entree-hero", "label": "Entrée héro",
  "keyframes": [
    { "offset": 0, "opacity": 0, "y": 40, "blur": 8 },
    { "offset": 60, "rotate": 3, "scale": 1.05 },
    { "offset": 100, "opacity": 1, "y": 0, "blur": 0, "rotate": 0, "scale": 1 }
  ] }
```

`name` (`[a-z][a-z0-9-]*`, unique, distinct des effets intégrés) devient `@keyframes sf-<name>` dans
`app/globals.css`. Chaque étape (`offset` 0–100 %) ne définit que les canaux animés : `opacity` (0–1),
`x`/`y` (px), `scale`, `rotate` (degrés), `blur` (px). 2 à 24 étapes.

### Asset

```json
{ "id": "ast_x", "name": "hero.webp", "folder": "Images", "fileName": "hero-ab12cd.webp",
  "mime": "image/webp", "size": 48213, "kind": "image", "width": 1600, "height": 900,
  "createdAt": "…" }
```

Référencé dans les props par `/assets/<fileName>` ; exporté dans `public/assets/<fileName>`.
Le JSON ne contient **pas** les fichiers binaires : l'export ZIP les inclut.

## Compatibilité

- `formatVersion` augmente à chaque changement incompatible ; une migration
  `version → version + 1` est alors ajoutée dans `MIGRATIONS`.
- Un document d'une version future est refusé.
