# StudioFlow — Architecture technique

> Nom de code du dépôt : **PixelFlow**. Nom produit temporaire : **StudioFlow**.
> Ce document est la référence d'architecture. Toute évolution structurelle doit le mettre à jour.

## 1. Analyse du besoin

StudioFlow doit permettre de travailler simultanément sur trois représentations d'un site :

| Représentation | Rôle | Qui l'écrit |
| --- | --- | --- |
| **Modèle de document** (JSON typé) | Source de vérité unique | Toutes les actions de l'éditeur, le parseur de code, (plus tard) l'IA et le MCP |
| **Code React/Tailwind** | Projection lisible et éditable du modèle | Généré par `codegen` ; édité par l'utilisateur puis ré-analysé par `parser` |
| **Rendu** (canvas + preview) | Projection visuelle | Généré à partir du modèle |

Décision fondatrice : **on ne synchronise jamais deux chaînes de code entre elles**. Le code n'est
qu'une *vue* du modèle. Quand l'utilisateur modifie le code, on le parse vers une représentation
intermédiaire, on la valide, puis on la *réconcilie* avec le modèle. Le code affiché est ensuite
régénéré depuis le modèle.

```
                ┌──────────────────────────────┐
   actions UI ─▶│  Document model (Zod-validé) │◀─ parser(JSX ⟶ IR ⟶ nodes)
                └───────┬──────────────┬───────┘
                        │              │
                 codegen│              │resolveStyles
                        ▼              ▼
              React/Tailwind TSX   Canvas (HTML + styles inline calculés)
                        │
                        ├─▶ Preview iframe sandboxée (Tailwind v4 navigateur, sans same-origin)
                        └─▶ Export ZIP (projet Next.js) / Export JSON (versionné)
```

## 2. Vue d'ensemble du monorepo

```
pixelflow/
├── apps/studio/            Application Next.js (éditeur + API)
├── apps/desktop/           Application de bureau Electron (hors workspace pnpm)
├── packages/core/          Cœur pur TypeScript, sans dépendance DOM/Node :
│   ├── model/              schémas Zod, types, opérations, factories
│   ├── tailwind/           table bidirectionnelle style ⟷ classes Tailwind ⟷ CSS
│   ├── codegen/            modèle ⟶ TSX React/Tailwind (source), + CSS pur, HTML, Vue, Svelte, Astro, SolidJS, Angular (sens unique)
│   ├── parser/             TSX ⟶ IR ⟶ modèle (sous-ensemble supporté)
│   ├── templates/          bibliothèque de composants (Hero, Navbar…)
│   └── export/             export JSON versionné + projet complet par langage (fichiers ⟶ ZIP)
├── packages/storage/       Dépôt de projets (adapter fichiers local, interface pour Postgres)
├── packages/mcp-server/    Serveur MCP (SDK officiel, stdio), lecture + édition
└── docs/                   Architecture, format JSON, syntaxe supportée, MCP, roadmap
```

Le cœur (`@studioflow/core`) est **pur** : il tourne à l'identique dans le navigateur (éditeur),
dans Node (API, export, MCP) et dans les tests. C'est ce qui rend l'architecture évolutive :
l'IA, le MCP ou une future CLI réutilisent exactement les mêmes opérations.

## 3. Modèle de document

Voir `packages/core/src/model/schema.ts` (source exécutable) et `docs/JSON_FORMAT.md`.

```
Project
├── schemaVersion        (migrations explicites)
├── id, name, createdAt, updatedAt
├── breakpoints[]        { id, label, below(px) }   ex. tablet <1024, mobile <768, custom
├── tokens               { colors{name:value}, fonts{name:stack} }  ⟶ @theme Tailwind
├── assets[]             { id, name, folder, fileName, mime, size, kind }
├── components[]         composants personnalisés : { id, name, rootId, nodes{} }
└── pages[]
    ├── id, name, path ("/", "/about"), isHome
    ├── seo              { title, description, ogTitle, ogDescription, ogImage }
    ├── rootId           nœud <main> racine (non supprimable)
    ├── nodes            Record<id, Node>  — arbre normalisé (O(1) lookup, déplacements simples)
    └── codeOverride?    code utilisateur hors périmètre visuel, préservé tel quel
```

### Nœud (Node)

```ts
{
  id: string,
  type: "container" | "heading" | "text" | "button" | "link" | "image" | "video"
      | "icon" | "divider" | "spacer" | "form" | "input" | "textarea" | "label",
  tag?: "div" | "section" | "header" | "footer" | "nav" | "main" | "article" | "aside" | "ul" | "li" | ...,
  name?: string,                  // nom affiché dans Layers ; nom de composant à l'export
  props: Record<string,string>,   // text, href, src, alt, level, placeholder, icon…
  style: Style,                   // styles de base (desktop)
  responsive: Record<bpId,Style>, // surcharges par breakpoint
  hover: Style,                   // état :hover
  animation?: { preset, trigger: "load"|"scroll", duration, delay, easing },
  extraClasses: string[],         // classes Tailwind valides mais non éditables visuellement (préservées)
  children: string[],
  editor: { hidden?, locked? }    // métadonnées éditeur, jamais exportées
}
```

`Style` est un dictionnaire `StyleKey → string`. Une valeur est soit un **token** de thème
(`"lg"`, `"blue-600"`, `"primary"`, `"7xl"`), soit une **valeur CSS brute** (`"13px"`, `"#2563eb"`).
L'espacement est normalisé en `px` (`p-4` ⟷ `"16px"`). Le même dictionnaire pilote les trois
projections (classes, CSS du canvas, panneau de propriétés), via `tailwind/properties.ts`.

### Responsive : desktop-first

Les designers conçoivent d'abord en desktop (Webflow, Framer). Les styles de base s'appliquent
partout ; chaque breakpoint surcharge vers le bas avec les variantes Tailwind v4 `max-*` :

| Breakpoint | Condition | Variante générée |
| --- | --- | --- |
| Desktop (base) | toujours | `grid-cols-3` |
| Tablet | `width < 1024px` | `max-lg:grid-cols-2` |
| Mobile | `width < 768px` | `max-md:grid-cols-1` |
| Personnalisé | `width < Npx` | `max-[900px]:…` ou `max-sm`/`max-xl`… si N correspond |

### Composants liés et variantes

`project.components[]` contient l'arbre maître de chaque composant. Une copie est un sous-arbre
ordinaire de la page : sa racine porte `instance: { componentId, variantId? }` et chaque nœud
`editor.master` (id du nœud maître correspondant). Le générateur, le canvas, l'aperçu et l'export
n'ont donc rien de spécial à faire.

`reconcileComponents` (`core/model/components.ts`) est appelé par `commit` après chaque recette
(et par les outils IA) : si la partie partagée d'une copie (type, balise, nom, styles, responsive,
survol, animation, classes, structure) ne correspond plus au maître, cette copie devient le
nouveau maître, puis toutes les autres copies sont reconstruites en conservant leurs ids et leur
contenu (`props`). Une variante stocke des surcharges `style`/`hover` par nœud maître ; tant
qu'une copie affiche une variante, ses modifications de style vont dans la variante. Les copies
imbriquées sont aplaties et les liens orphelins nettoyés. Le parseur conserve `instance` comme
`editor`, si bien qu'une modification dans l'éditeur de code se propage aussi.

Tailwind v4 ordonne les `max-*` du plus large au plus étroit : la cascade du canvas
(`resolveStyle`) reproduit exactement cet ordre. Les variantes mobile-first
(`sm:/md:/lg:`) ne sont **pas** interprétées visuellement en V1 : elles sont conservées telles
quelles dans `extraClasses`, avec un avertissement, afin de garder une sémantique unique et fiable.

### Bibliothèques

Un projet avec `settings.library` partage ses composants. `GET /api/libraries` liste les
bibliothèques et l'empreinte (`componentHash`, cyrb53 du contenu) de chaque composant.
`POST /api/projects/[id]/libraries` prépare une copie : composants (avec `source`), images copiées
dans le projet sous des noms libres, couleurs / polices / animations utilisées. L'éditeur
l'applique dans un `commit` (`applyLibraryImport`) : les tokens existants ne sont jamais écrasés ;
un composant déjà présent est remplacé puis `refreshInstances` reconstruit toutes ses copies
**avant** la réconciliation (sinon les anciennes copies seraient prises pour des modifications et
repoussées). Une empreinte différente côté bibliothèque fait apparaître « Mettre à jour ».

### Export des composants liés

`export/react-components.ts` écrit chaque composant dans `components/<Nom>.tsx` : les contenus
(textes, `href`, `src`, `alt`…) deviennent des props typées dont la valeur par défaut est celle du
maître, et les variantes une prop `variant` qui choisit les classes (`{ "default": "…", "sombre": "…" }[variant]`).
Chaque copie d'une page est rendue `<Nom prop="…" variant="…" />` avec seulement les props qui
diffèrent. Le générateur reçoit ces substitutions par `CodegenOptions.propExpr`, `classExpr` et
`componentProps` : la génération de la vue code (et donc l'aller-retour) n'est pas modifiée.

## 4. Synchronisation Design ↔ Code

### Design ⟶ Code
Chaque opération modifie le modèle (store Zustand + Immer, historique undo/redo par snapshots
structurellement partagés). Le code de la page est une fonction pure `generatePageCode(project, page)`
mémoïsée : aucune désynchronisation possible.

### Code ⟶ Design
1. L'utilisateur tape dans CodeMirror ; après 400 ms d'inactivité :
2. `parsePageCode(code)` : `@babel/parser` (TSX) ⟶ AST ⟶ **IR** (`IRElement { tag, attrs, classes, text, children }`).
3. Validation du périmètre (`docs/SUPPORTED_SYNTAX.md`) ⟶ diagnostics `error | warning | info` avec position.
4. Si erreur de syntaxe : affichage dans la barre de diagnostics, le modèle n'est pas touché.
5. Si construction hors périmètre (expression `{…}`, `.map`, hooks, composant inconnu…) :
   le code est **préservé** dans `page.codeOverride`, le canvas affiche la dernière version visuelle
   valide avec un bandeau « synchronisation visuelle suspendue », et l'export utilise le code utilisateur.
   L'utilisateur peut revenir au code généré en un clic.
6. Sinon : IR ⟶ nœuds, **réconciliation** avec l'arbre existant (correspondance par position +
   type pour conserver les ids, la sélection, le nom des calques et les métadonnées éditeur), puis
   commit dans l'historique (annulable).
7. Pendant que l'éditeur de code a le focus, son texte n'est pas réécrit (pas de saut de curseur).
   À la perte de focus, le code est reformaté depuis le modèle.

Les classes inconnues mais valides sont conservées (`extraClasses`) : jamais de perte silencieuse.

## 5. Rendu

* **Canvas** : vrais éléments HTML rendus par React avec des styles inline calculés par
  `resolveStyle(node, viewportWidth)` (cascade base ⟶ breakpoints). Les overlays de sélection,
  poignées de redimensionnement, guides et indicateurs de dépôt sont dessinés dans une couche
  séparée à partir des `getBoundingClientRect` des éléments.
* **Preview** : `<iframe sandbox="allow-scripts">` **sans** `allow-same-origin` : origine opaque,
  aucun accès aux cookies, au stockage, ni à l'API de l'application. On y injecte le HTML statique
  généré et le compilateur Tailwind v4 navigateur (servi localement, pas de CDN). Les classes
  préservées, les états `hover`, animations et media queries y sont donc rendus à l'identique de
  l'export. Le code de l'utilisateur n'est **jamais** exécuté : seul le HTML dérivé du modèle l'est.

## 6. Bibliothèques retenues

| Besoin | Choix | Raison |
| --- | --- | --- |
| Framework | Next.js 16 (App Router), React 19, TypeScript strict | demandé ; API routes locales |
| Styles éditeur | Tailwind CSS v4 + composants style shadcn/ui (Radix) | cohérence avec le code généré |
| Icônes | lucide-react | aussi utilisé dans les sites exportés |
| État | Zustand + Immer | store simple, patchs immuables, snapshots pour l'historique |
| Panneaux | react-resizable-panels | panneaux redimensionnables persistés |
| Éditeur de code | CodeMirror 6 | léger, 100 % local (Monaco charge son loader depuis un CDN par défaut), diagnostics natifs |
| Parseur | @babel/parser (plugins jsx + typescript) | AST fiable avec positions, tourne dans le navigateur |
| Drag & Drop | contrôleur pointeur maison | dnd-kit a été évalué : l'arbre imbriqué, les dépôts inter-surfaces (bibliothèque ⟶ canvas zoomé ⟶ calques) et le calcul avant/après/dedans selon l'axe flex sont plus simples et plus fiables avec un contrôleur dédié de ~200 lignes |
| Validation | Zod 4 | schémas partagés client/serveur/MCP |
| ZIP | JSZip | navigateur + Node |
| MCP | @modelcontextprotocol/sdk | SDK officiel, transport stdio |
| Tests | Vitest (unitaires/intégration), Playwright (E2E) | |

## 7. Backend et persistance

* **V1 (local)** : `@studioflow/storage` expose une interface `ProjectRepository` et un adapter
  `FileProjectRepository` (JSON par projet, écritures atomiques via fichier temporaire + rename,
  dossier d'assets par projet, snapshots de versions). Aucun service payant, aucun serveur à installer.
* Les routes API Next.js valident toutes les entrées avec Zod, n'acceptent que des ids
  `^[A-Za-z0-9_-]+$` (pas de traversée de chemin), valident les fichiers importés (type MIME
  *et* signature binaire, taille max, SVG nettoyé des scripts).
* **Comptes** (`lib/server/auth.ts`) : utilisateurs dans `settings/users.json`, mots de passe
  scrypt, session sans état (cookie signé HMAC portant id, `sessionVersion` et expiration).
  `lib/server/guard.ts` applique hôte, anti-CSRF et connexion ; il est appelé par `proxy.ts` et,
  pour les routes d'envoi exclues du matcher (Next.js tronque à 10 Mo les corps qui traversent le
  proxy), par ces routes elles-mêmes.
* **Présence** (`lib/server/presence.ts`) : hub en mémoire par projet, flux SSE
  `GET /api/projects/[id]/presence` (moi, pairs, mouvements, enregistrements) et `POST` limités à
  ~20/s par client pour le curseur, la sélection et la page. Un enregistrement (`PUT`) notifie les
  autres clients, qui rechargent immédiatement (`checkExternalChanges`). Un seul processus serveur
  est supposé (homelab).
* **Homelab** : `Dockerfile` multi-étapes, données dans le volume `/data`, `instrumentation.ts`
  affiche le code d'installation au démarrage. Voir HOMELAB.md.
* **Application de bureau** : `apps/desktop` (Electron) charge le serveur choisi ; electron-updater
  lit `/api/desktop/updates/` (fichiers publiés depuis `/telechargements`, stockés dans
  `<données>/desktop/updates`). Voir DESKTOP.md.
* **Phase 2** : adapter `PostgresProjectRepository` (Drizzle ORM) derrière la même interface,
  OAuth, permissions par projet (owner/editor/viewer), stockage d'assets compatible S3. Rien dans
  le cœur ne dépend de l'adapter choisi.

## 8. Serveur MCP

Processus séparé (`packages/mcp-server`), transport stdio, qui lit et écrit le même
dépôt que l'application via `ProjectRepository`. Il n'expose aucun accès arbitraire au système de
fichiers : les ids sont validés, les chemins sont calculés par le dépôt. Voir `docs/MCP.md`.

## 9. Intégration IA

`core/ai/tools.ts` définit les outils de site (lister/lire/écrire/créer/supprimer une page, ajouter
une section, modifier les tokens) avec des schémas Zod. Ils sont partagés par :

* l'assistant de l'éditeur (`app/api/ai/chat`) : boucle d'outils en streaming avec l'API Claude,
  le projet modifié est renvoyé au client et appliqué via `commit` (donc annulable) ;
* le serveur MCP : Claude Code modifie le dépôt de projets (version créée avant chaque écriture) ;
  l'éditeur détecte le changement (`useExternalChanges`, sondage de `?meta=1`) et l'adopte.

**Vision.** L'assistant intégré dispose d'un outil client `view_page` : la route met le tour en
pause (évènement `capture` + résultats déjà calculés), l'éditeur affiche la page demandée, la
capture avec `modern-screenshot` (découpée en tuiles JPEG de 1100 × 1400 px max) et relance la
route avec `resume`. L'utilisateur peut aussi joindre des images (capture d'un site, maquette),
redimensionnées et découpées de la même façon côté navigateur.

Le code écrit par Claude passe par le même parseur que l'éditeur de code : jamais évalué, et rejeté
s'il n'est pas représentable. L'éditeur reste entièrement utilisable sans IA.

## 10. Sécurité

* Aperçu isolé (iframe sandboxée, origine opaque) ; le canvas ne rend que des éléments issus d'une
  liste blanche (`<script>`, `on*`, `javascript:` sont refusés par le parseur et le schéma).
* `href`/`src` filtrés (`http(s)`, `mailto:`, `tel:`, `#`, chemins relatifs, `/assets/…`).
* L'export n'écrit que des chemins calculés (pas de chemins issus de l'utilisateur sans
  normalisation) ; noms de composants assainis en identifiants PascalCase.
* API liée à `localhost` en local ; en mode réseau, comptes obligatoires (voir SECURITY.md).

## Langages de sortie

`codegen/targets.ts` déclare les langages (`TARGETS`) et produit les fichiers d'une page (`generatePageFiles`) ;
`export/targets.ts` assemble un projet complet par langage (`exportProject`). React + Tailwind reste la source :
c'est le seul format ré-analysé vers le modèle. Les autres sont des projections à sens unique du même arbre :

- `codegen/markup.ts` : rendu HTML (attributs HTML, balises fermées, `{`/`}` échappés pour Vue, Svelte, Astro, Solid et Angular, `@` pour Angular),
  icônes lucide en SVG en ligne (`icon-svgs.generated.ts`, généré par `node scripts/gen-icons.mjs`).
- `codegen/components-markup.ts` : pour Vue, Svelte, Astro et SolidJS, composants liés ⟶ fichiers avec props de contenu et prop
  `variant` (classes par variante dans le script), sections nommées ⟶ composants ; les pages les importent.
- `codegen/css.ts` : styles du modèle ⟶ CSS pur, avec la même sémantique que les classes Tailwind
  (tokens en variables CSS, `:hover`, `@media (width < N px)` desktop-first, animations, interligne conservé).
- Chaque export a été construit (`npm install && npm run build`) et comparé visuellement au rendu React + Tailwind.

## Interactions au clic

`model/interactions.ts` : un élément porte `props.clickAction` (`toggle`, `show`, `hide`, `tab`) et `props.clickTarget`
(l'id HTML de la cible, créé depuis le nom du calque par `ensureElementId`) ; `props.hidden` masque un élément au chargement.
Ce sont de simples attributs (`data-sf-action`, `data-sf-target`, `hidden`) : le code React reste déclaratif et ré-analysable.
Un script commun (`INTERACTIONS_JS`, délégation de clic + `aria-expanded` / `aria-selected`) est ajouté à l'aperçu et à
chaque export qui en a besoin. Sur le canvas, les éléments masqués restent visibles (pointillés orange) pour rester éditables.

## Scènes 3D (three.js)

`model/scene3d.ts` : un élément porte `props.sceneShape` (`cube`, `sphere`, `torus`, `knot`, `icosahedron`, `model`),
`sceneColor`, `sceneModel` (URL d'un `.glb`, passée par `sanitizeUrl`) et `sceneSpin`. Dans le code ce sont des attributs
`data-sf-3d*` (ré-analysables, aller-retour inchangé). Le module `SCENE3D_JS` importe `three` par son nom :
- les projets avec bundler (Next, Vue, Svelte, Astro, Solid) ajoutent la dépendance `three` et importent le module
  (Next : composant client `app/Scenes3D.tsx` dans le layout ; Svelte : `onMount`) ;
- les pages sans bundler (HTML, Angular) déclarent un *import map* vers jsDelivr ;
- l'aperçu utilise un *import map* vers `/vendor/three/…`, servi localement (chemins filtrés par motif strict, CORS).
Un `MutationObserver` monte les nouvelles scènes et libère celles qui disparaissent (navigation côté client).
Sur le canvas, `editor/canvas/SceneCanvas.tsx` dessine la scène en direct (pointer-events désactivés pour garder la sélection).
Les `.glb` sont acceptés dans les médias (signature `glTF`, 30 Mo max).

## Modèles de site

`templates/sites.ts` : `SITE_TEMPLATES` (thème, pages faites de blocs, dictionnaire de textes) et
`createProjectFromTemplate`. `POST /api/projects` accepte `{ name, template }` ou `{ name, from }` (copie d'un projet
marqué `settings.template`). Une section pleine largeur (`section`, `header`, `footer`) insérée depuis la bibliothèque
se place toujours au niveau de la page, après la section sélectionnée (`pageLevel` dans `editor/actions.ts`).

## Clients et accès par projet

- Rôles globaux (`lib/roles.ts`) : `admin`, `editor` (tous les projets) et `client`.
- Un client n'atteint que les projets partagés avec lui : `<data>/settings/access.json`
  (`lib/server/access.ts`), rôle `viewer` (vue en direct, réponses) ou `editor` (contenu, médias, versions, export).
- Contrôle central : `guard.ts` appelle `clientRule()` pour **chaque** requête d'un compte client ;
  tout ce qui n'est pas listé est refusé (autres projets : 404, pages et API d'équipe : 403 ou retour à l'accueil).
  `GET /api/projects` filtre la liste, `GET /api/users` ne renvoie que le client lui-même.
- Vue en direct `/voir/<id>` (`app/voir/[projectId]/LiveView.tsx`) : même rendu que l'aperçu (`buildPreviewHtml`),
  reconstruit à chaque événement `saved` du flux de présence ; la position de défilement est conservée.

## Formulaires

- `POST /api/f/<projectId>?form=<nom>` (`app/api/f/[id]/route.ts`) : public, toutes origines (exclu du contrôle
  same-origin dans `guard.ts`), 64 Ko max, 50 champs, 20 envois / 10 min par expéditeur, champ piège `_gotcha`.
  Réponse HTML (« Retour au site ») ou JSON si `Accept: application/json`.
- Stockage `<data>/submissions/<id>.jsonl` + webhook dans `<id>.json` (`lib/server/forms.ts`) ; l'événement
  de présence `submission` prévient les éditeurs. Gestion : `/api/projects/<id>/submissions` (GET, `?format=csv`, DELETE, PUT webhook).
- Côté modèle, rien de spécial : la propriété `action` (+ `method`) du formulaire pointe vers ce point d'envoi.
- `insertFragment` rend uniques les `id` HTML d'un bloc inséré plusieurs fois et met à jour ses cibles
  (`clickTarget`, `htmlFor`), ce qui permet des id lisibles comme `menu-mobile` dans les blocs.

## Liens d'aperçu public

- `lib/server/public-links.ts` : jetons de 24 octets aléatoires dans `<data>/settings/public-links.json`, avec
  expiration facultative ; gérés par l'équipe via `/api/projects/<id>/public-links`.
- Pages et API publiques (préfixes `/p/` et `/api/public/` dans `guard.ts`, GET uniquement) :
  `GET /api/public/<jeton>` (projet + jeton d'accès aux images) et `/api/public/<jeton>/live` (SSE).
  Le flux s'appuie sur `watch()` de `presence.ts` : il reçoit `saved` sans apparaître comme participant,
  et se ferme si le lien est révoqué ou expire.
- La page `/p/<jeton>` réutilise `LiveView` (mode public : ni réponses, ni édition, ni compte).

## Publication SFTP

- `lib/server/publish.ts` : réglages dans `<data>/publish/<id>.json` (0600, secrets jamais renvoyés), export
  `html-css` sans `README.md` ni `design/`, envoi via `ssh2-sftp-client` (`serverExternalPackages` dans next.config).
- Empreinte SHA-256 de la clé du serveur épinglée au premier test (`testSftp`) ; ensuite `hostVerifier` refuse
  toute autre clé (`hostkey-changed`) jusqu'à une acceptation explicite (`trust`).
- `syncSite` envoie les fichiers puis supprime ceux de la publication précédente qui n'existent plus, d'après le
  manifeste `.studioflow.json` du dossier distant (jamais les fichiers du client, jamais hors du dossier).
- Tests : `publish.test.ts` utilise un faux système de fichiers ; un vrai aller-retour tourne si
  `STUDIOFLOW_TEST_SFTP=hôte:port:utilisateur:motdepasse:dossier-personnel` pointe vers un serveur SFTP de test
  (aussi utilisé par le test e2e « publish the site over SFTP »).
