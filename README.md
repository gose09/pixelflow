# StudioFlow (PixelFlow)

Éditeur visuel de sites web qui produit, en temps réel, du **vrai code React + Tailwind CSS**,
avec une synchronisation **bidirectionnelle** design ⇄ code, un export de projet **Next.js
exécutable** et un **serveur MCP** pour que Claude Code (ou tout client MCP) puisse lire les projets.

Tout fonctionne en local, sans service payant, ou sur un **homelab** (image Docker, comptes
utilisateurs, curseurs en direct, application de bureau avec mises à jour). L'assistant Claude
intégré est optionnel : il s'active avec une clé d'API Anthropic, ou en branchant Claude Code via
le serveur MCP.

![statut](https://img.shields.io/badge/statut-V1%20locale-7b6cff)

![L'éditeur : une scène 3D (three.js) sélectionnée et ses réglages](docs/screenshots/scene-3d.png)

<table>
  <tr>
    <td><img src="docs/screenshots/accueil.png" alt="Accueil : modèles de site et projets" /><br /><sub>Accueil : modèles de site complets</sub></td>
    <td><img src="docs/screenshots/modele-restaurant.png" alt="Projet créé depuis le modèle Restaurant" /><br /><sub>Un site créé depuis le modèle « Restaurant »</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/proprietes.png" alt="Panneau des propriétés" /><br /><sub>Propriétés : contenu, taille, mise en page, typographie</sub></td>
    <td><img src="docs/screenshots/interactions.png" alt="Interactions au clic" /><br /><sub>Interactions au clic (accordéon)</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/code-react.png" alt="Code React + Tailwind synchronisé" /><br /><sub>Code React + Tailwind synchronisé avec le design</sub></td>
    <td><img src="docs/screenshots/code-vue.png" alt="La même page en Vue" /><br /><sub>La même page en Vue (9 langages)</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/export.png" alt="Export en 9 langages" /><br /><sub>Export d'un projet prêt à lancer</sub></td>
    <td><img src="docs/screenshots/utilisateurs.png" alt="Utilisateurs et invitations" /><br /><sub>Comptes, rôles et liens d'invitation</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/partager.png" alt="Partager un projet avec un client" /><br /><sub>Partager un projet avec un client</sub></td>
    <td><img src="docs/screenshots/vue-client.png" alt="Vue client en direct" /><br /><sub>Le client voit son site en direct</sub></td>
  </tr>
</table>

Les captures se régénèrent avec `pnpm build` puis `node scripts/screenshots.mjs`.

## Démarrage rapide

Prérequis : Node.js ≥ 20 et pnpm 10 (`corepack enable`).

```bash
pnpm install
```

```bash
pnpm dev
```

Ouvrir http://127.0.0.1:3000. Les projets sont enregistrés dans `~/.studioflow/data`
(modifiable avec la variable `STUDIOFLOW_DATA_DIR`).

Production locale :

```bash
pnpm build && pnpm start
```

Sur un homelab / serveur (Docker) : voir [docs/HOMELAB.md](docs/HOMELAB.md).

```bash
docker compose up -d --build
```

## Ce que fait la V1

| Domaine | Fonctionnalités |
| --- | --- |
| Interface | Entièrement en français, thème clair façon builder (rail d'icônes, onglets Design / Interactions / Calques, barre d'outils de sélection), panneaux redimensionnables, barre supérieure (projet, sauvegarde auto, undo/redo, viewport, zoom, grille/snap, modes, sync, versions, réglages, export) |
| Canvas | Rendu en vrais éléments HTML/CSS, sélection (multi avec Maj), survol, déplacement par glisser-déposer, redimensionnement avec snap grille + guides, éléments `absolute` déplaçables, zoom/pan (molette, Ctrl+molette, Espace), visualisation du padding, édition de texte au double-clic, copier/coller/dupliquer/couper/grouper |
| Propriétés | Contenu, layout flex/grid, position, overflow, z-index, dimensions, marges/padding, typographie, couleurs (tokens, palette Tailwind, sélecteur), dégradés, opacité, bordures, rayon, ombre, état *hover*, animations, classes libres — appliqués immédiatement |
| Modes | Design / Split / Code / Preview |
| Code | Code React + Tailwind généré en direct (CodeMirror), édition du code ⇒ mise à jour du design, erreurs de syntaxe localisées, code hors périmètre préservé (avec avertissement) |
| Responsive | Desktop / Tablette / Mobile + breakpoints personnalisés, surcharges par breakpoint (`max-lg:`, `max-md:`, `max-[Npx]:`), indicateur de valeur héritée |
| Pages | Créer, renommer, dupliquer, supprimer, page d'accueil, routes, SEO + Open Graph |
| Composants | 14 éléments de base + 18 blocs (navbar avec menu ☰ sur mobile, hero ×3 dont 3D, scène 3D, accordéon, onglets, features, pricing, témoignages, FAQ, contact, newsletter, galerie, blog, produits, CTA, footer), **composants liés** (une modification de style ou de structure s'applique à toutes les copies, les textes restent propres à chaque copie) avec **variantes** et détachement |
| Assets | Upload WebP/PNG/JPG/GIF/AVIF/SVG, polices, vidéos ; dossiers ; validation (extension, MIME, signature binaire, SVG sans script) ; références conservées à l'export |
| Animations (façon Webflow) | Onglet **Animations** : bibliothèque de 20 effets (entrées, sorties, attention, boucles) prévisualisables au survol ; **éditeur de timeline à keyframes** (opacité, déplacement X/Y, échelle, rotation, flou) avec aperçu en direct, ajout d'étapes par double-clic et glisser-déposer ; déclencheurs **au chargement, à l'apparition au scroll, pendant le scroll (suivi), au survol** ; durée, délai, 9 courbes (dont rebond et expo), répétitions/boucle infinie, sens (aller-retour…) ; **cascade** sur les enfants ; lecture sur le canvas ; 100 % CSS natif dans l'export ; `prefers-reduced-motion` respecté |
| Aperçu | iframe *sandbox* (origine opaque) avec compilation Tailwind locale, navigation entre pages ; la page est rendue à sa vraie largeur et **réduite pour tenir dans le panneau** (les media queries restent justes) |
| Clients et vue en direct | Rôle **Client** : ne voit que les projets partagés avec lui (menu **Partager…** d'un projet ou bouton **Partager** de l'éditeur), en **lecture** (vue en direct) ou en **édition** (sans Claude ni bibliothèques) ; lien d'invitation qui partage directement le projet ; page **`/voir/<projet>`** : le site tel que les visiteurs le verront, mis à jour à chaque enregistrement de l'équipe, avec pages, tailles d'écran et réponses des formulaires |
| Lien d'aperçu public | Bouton **Partager → Lien d'aperçu public** : un lien secret `/p/<jeton>` qui montre le site en direct **sans compte** (prospect, client pressé), durée 7 jours à sans limite, révocable à tout moment, non indexé |
| Publication SFTP | Bouton **Publier** de l'éditeur : envoie le site (HTML + CSS, sans dépendance) chez l'hébergeur du client (OVH, o2switch, VPS…) ; mot de passe ou clé SSH gardés côté serveur, **empreinte du serveur vérifiée** (enregistrée au premier test, tout changement est bloqué), seuls les fichiers déjà envoyés par StudioFlow sont remplacés ou supprimés |
| Formulaires | Propriété **Envoi** d'un formulaire : **StudioFlow** (réponses enregistrées sur le serveur, `POST /api/f/<projet>` ouvert à tous les sites, anti-spam par champ piège et limite de débit), URL externe (Formspree, votre serveur…) ou aucun ; fenêtre **Réponses** (liste, suppression, export CSV pour Excel) ; **webhook** JSON facultatif (Zapier, Make, n8n, Slack) |
| Sauvegarde | Auto-save (800 ms), détection de conflit (409), versions nommées et restauration |
| Export | JSON versionné et documenté ; ZIP d'un projet exécutable dans **9 langages** : React + Tailwind (Next.js), React + CSS Modules, HTML + Tailwind, HTML + CSS pur, Vue 3, Svelte (SvelteKit), Astro, SolidJS (Vite), Angular |
| Composants Vue / Svelte / Astro / Solid | Les composants liés deviennent `Carte.vue` / `Carte.svelte` / `Carte.astro` / `Carte.jsx` avec props de contenu et `variant` ; les sections nommées (Navbar, Hero…) deviennent des composants importés par les pages |
| Langages dans la vue code | Sélecteur de langage : la page s'affiche en Vue, Svelte, Astro, SolidJS, Angular, HTML ou CSS (lecture seule, onglets par fichier) ; React + Tailwind reste le format éditable synchronisé avec le design |
| Assistant Claude | Panneau de chat (clé d'API stockée côté serveur) : Claude crée et modifie les pages via des outils validés par Zod, **regarde le rendu** (captures du canvas) pour corriger son travail et **reproduit un site à partir d'une image** jointe ; chaque changement est annulable |
| Modèles de site | Sur l'accueil, **5 sites complets** (Startup / SaaS, Restaurant, Portfolio, Boutique, Événement) : plusieurs pages, textes adaptés, couleurs et police, navigation reliée aux pages ; **Enregistrer comme modèle** sur n'importe quel projet pour repartir de lui (« Mes modèles ») |
| Scènes 3D (three.js) | Blocs **Scène 3D** et **Hero 3D** : cube, sphère, anneau, nœud, cristal ou **modèle .glb importé**, couleur, vitesse de rotation, orientable à la souris / au doigt ; rendu en direct sur le canvas, dans l'aperçu et dans les 9 exports (attributs `data-sf-3d` + un petit module three.js, `prefers-reduced-motion` respecté) |
| Pages | Création en un clic à partir de modèles (accueil, à propos, tarifs, blog, boutique, contact), onglets de pages sur le canvas |
| Comptes et équipe | Connexion par identifiant + mot de passe (scrypt), rôles administrateur / éditeur / client, gestion des utilisateurs, code d'installation pour le premier compte ; en local sans compte, protection facultative |
| Présence en direct | Avatars des personnes sur le projet, **curseurs et sélections des autres en temps réel** sur la même page, clic sur un avatar pour rejoindre sa page, rechargement instantané des modifications enregistrées par les autres |
| Critique design | Claude regarde chaque page en desktop et mobile (lecture seule) et liste les problèmes par priorité, avec un bouton **Corriger** par point ou **Corriger les points importants** |
| Bibliothèques | Un projet marqué « bibliothèque » partage ses composants liés (et variantes) avec tous les autres projets ; images, couleurs et animations suivent ; bouton **Mettre à jour** quand la bibliothèque change |
| Interactions au clic | Onglet **Interactions → Au clic** : afficher, masquer, basculer ou ouvrir un onglet sur n'importe quel élément ; « masqué au chargement » ; blocs prêts **Accordéon** et **Onglets** ; fonctionne dans l'aperçu et dans les 9 langages exportés (attributs `data-sf-*` + un script de 1 Ko, le code React reste synchronisé) |
| Utilisateurs | Page **Utilisateurs** (lien sur l'accueil) : **liens d'invitation** à usage unique (la personne choisit son identifiant et son mot de passe ; seul un hachage du lien est stocké, expiration 1 à 30 jours, révocables), créer des comptes, changer les rôles, réinitialiser les mots de passe ; en mode local, création du compte administrateur en un clic |
| Export React | Les composants liés deviennent de vrais composants (`components/Carte.tsx`) avec props de contenu typées et prop `variant` ; chaque copie est écrite `<Carte titre="…" variant="sombre" />` |
| Homelab | Image Docker + `docker-compose.yml`, volume de données, healthcheck, script de mise à jour `scripts/update.sh` |
| Application de bureau | Electron (`apps/desktop`) connectée à ton serveur ; page **Application de bureau** pour télécharger et publier les versions ; bouton **Nouvelle mise à jour** dans l'app ; build Windows / macOS / Linux par GitHub Actions |
| MCP | Serveur MCP officiel (stdio) : 11 outils de lecture + outils d'édition (pages, sections, tokens), mode lecture seule via `STUDIOFLOW_MCP_READONLY=1`, rechargement en direct dans l'éditeur |

Ce qui **n'est pas** implémenté est listé honnêtement dans [docs/ROADMAP.md](docs/ROADMAP.md)
(notamment : base Postgres, permissions par projet, co-édition simultanée d'un même élément).

## Structure

```
apps/studio            Application Next.js (éditeur + API)
apps/desktop           Application de bureau Electron (hors workspace pnpm : npm install à part)
packages/core          Modèle de document, mapping Tailwind, génération de code, parseur, templates, export
packages/storage       Persistance (adaptateur fichiers), validation des uploads
packages/mcp-server    Serveur MCP (lecture + édition via les outils partagés de core/ai)
docs/                  Architecture, format JSON, syntaxe supportée, MCP, sécurité, roadmap
```

## Tests

```bash
pnpm test
```

Tests unitaires et d'intégration (Vitest) : mapping Tailwind aller-retour, aller-retour
code ⇄ design **octet pour octet** sur tous les templates, opérations du modèle, export,
stockage, serveur MCP.

```bash
pnpm test:e2e
```

Tests E2E Playwright (construisent et lancent l'app sur le port 3100 avec un dossier de données temporaire).

```bash
pnpm typecheck
```

## Serveur MCP (Claude Code)

```bash
claude mcp add studioflow -- pnpm --dir /chemin/vers/pixelflow mcp
```

Détails, outils et ressources : [docs/MCP.md](docs/MCP.md).

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Format JSON](docs/JSON_FORMAT.md)
- [Syntaxe de code supportée par la synchronisation](docs/SUPPORTED_SYNTAX.md)
- [Serveur MCP](docs/MCP.md)
- [Homelab (Docker)](docs/HOMELAB.md)
- [Application de bureau](docs/DESKTOP.md)
- [Sécurité](docs/SECURITY.md)
- [Roadmap et limites connues](docs/ROADMAP.md)

## Raccourcis

| Action | Raccourci |
| --- | --- |
| Annuler / rétablir | Ctrl/⌘+Z, Ctrl/⌘+Maj+Z ou Ctrl/⌘+Y |
| Copier / coller / couper / dupliquer | Ctrl/⌘+C / V / X / D |
| Supprimer | Suppr / Retour arrière |
| Grouper dans un conteneur | Ctrl/⌘+G |
| Sélectionner le parent | Échap |
| Monter / descendre dans l'ordre | Ctrl/⌘+↑ / ↓ |
| Zoom ajusté / 100 % / ± | Maj+1 / Ctrl/⌘+0 / Ctrl/⌘+= et - |
| Afficher la grille | G |
| Masquer / afficher | Ctrl/⌘+Maj+H |
| Déplacer le canvas | Espace + glisser, ou clic molette |
