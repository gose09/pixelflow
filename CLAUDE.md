# CLAUDE.md — StudioFlow

Guide pour les agents qui travaillent sur ce dépôt.

## Commandes
- `pnpm install` puis `pnpm dev` (app sur http://127.0.0.1:3000)
- `pnpm test` — Vitest (core, storage, mcp-server, studio)
- `pnpm typecheck` — tsc dans chaque paquet
- `pnpm test:e2e` — Playwright (build + start sur le port 3100). Passer `--trace off` en CI.
- `pnpm mcp` — serveur MCP en stdio
- `pnpm build && node scripts/screenshots.mjs` — régénère les captures du README (`docs/screenshots/`)

## Architecture en une minute
- `packages/core` est la source de vérité, **sans dépendance React** : schémas Zod du document,
  opérations pures sur le modèle, mapping Style ⇄ classes Tailwind, génération JSX, parseur
  (Babel) code → IR → nœuds, templates, export. Tout ce qui peut être testé sans navigateur vit ici.
- `apps/studio` : Next.js 16 (`src/proxy.ts` remplace le middleware), store Zustand + Immer
  (`src/editor/store.ts`). **Toute modification du document passe par `commit(label, recipe)`**,
  qui gère historique, coalescence et autosave. Ne jamais muter `project` ailleurs. `commit` appelle
  `reconcileComponents` : une copie de composant lié modifiée met à jour le composant et ses autres copies.
- `packages/storage` : interface `ProjectRepository` + adaptateur fichiers. Un adaptateur Postgres
  doit implémenter la même interface.
- `packages/mcp-server` : uniquement via `ProjectRepository`. Les outils d'édition (partagés avec
  l'assistant de l'éditeur) vivent dans `core/ai/tools.ts` ; chaque écriture MCP crée une version
  avant modification. `STUDIOFLOW_MCP_READONLY=1` désactive l'écriture.
- Assistant Claude : `app/api/ai/*` (clé lue côté serveur, jamais renvoyée au navigateur). Le mode
  `critique` n'exécute que les outils de lecture.
- Comptes : `lib/server/auth.ts` ; contrôles d'accès dans `lib/server/guard.ts`, appelé par `proxy.ts`.
  Comptes « client » : accès par projet dans `lib/server/access.ts` (`clientRule`, liste blanche) — toute
  nouvelle route doit y être autorisée explicitement pour être visible d'un client.
  Formulaires publiés : `POST /api/f/<id>` (`lib/server/forms.ts`), seule route d'écriture ouverte aux autres origines.
  Liens d'aperçu public : `lib/server/public-links.ts` (`/p/<jeton>`, `/api/public/*`, lecture seule).
  Publication SFTP : `lib/server/publish.ts` (secrets côté serveur, empreinte du serveur épinglée).
  Une route qui reçoit plus de 10 Mo doit être exclue du matcher de `proxy.ts` **et** appeler `guard(req)`
  (Next.js tronque sinon le corps). Rôle admin : `requireAdmin(req)`.
- Scènes 3D : `core/model/scene3d.ts` (attributs `data-sf-3d*` + module three.js livré avec chaque export). Modèles de site : `core/templates/sites.ts`.
- Bibliothèques : `core/model/libraries.ts`. Après avoir remplacé un maître de l'extérieur, appeler
  `refreshInstances` avant la réconciliation.
- `apps/desktop` (Electron) est hors du workspace pnpm : `npm install` dans ce dossier.

## Règles invariantes
1. Design ⇄ code passe **toujours** par le modèle : on ne synchronise jamais deux chaînes de code.
2. Toute modification du générateur (`codegen/`) ou du mapping (`tailwind/`) doit garder vert le
   test d'aller-retour `parser/sync.test.ts` (génération → parsing → génération identique, ids stables).
3. Responsive desktop-first : styles de base = desktop, surcharges en `max-*`.
4. Les ids passent par `ID_RE` ; aucune donnée utilisateur ne compose un chemin de fichier.
5. Les URLs (href/src) passent par `sanitizeUrl` / `sanitizeSrc`.
6. L'aperçu s'exécute dans une iframe `sandbox="allow-scripts"` sans `allow-same-origin`.
7. Pas de bouton factice : une fonction non implémentée n'apparaît pas dans l'UI et est listée dans `docs/ROADMAP.md`.

## Conventions
- TypeScript strict + `noUncheckedIndexedAccess`. Les paquets exportent leurs sources TS (`transpilePackages`).
- `deepClone` (JSON) plutôt que `structuredClone` sur des brouillons Immer.
- Les fichiers de thème Tailwind sont générés : `node scripts/gen-theme.mjs`.
- Langages de sortie : `codegen/targets.ts` (+ `markup.ts`, `css.ts`) et `export/targets.ts`. Après un changement de
  `ICON_NAMES`, régénérer les SVG : `node scripts/gen-icons.mjs`.
- Ajouter une propriété de style : `STYLE_KEYS` (schema) → `tailwind/properties.ts` (classe, parsing, CSS)
  → panneau de propriétés → test d'aller-retour.
