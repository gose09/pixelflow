# Roadmap et limites connues

## V1 — livrée (ce dépôt)
Éditeur visuel complet en local : canvas HTML/CSS réel, panneau de propriétés, calques,
bibliothèque de composants, assets, pages + SEO, responsive desktop-first, animations façon Webflow (timelines à keyframes, déclencheurs, cascade), interface en français,
code React/Tailwind en temps réel avec synchronisation bidirectionnelle, aperçu sandboxé,
autosave + versions, export JSON et Next.js, assistant Claude intégré, serveur MCP (lecture + édition), tests
unitaires/intégration/E2E. Détails : [README](../README.md).

## Non implémenté en V1 (volontairement)

| Élément du cahier des charges | État | Remarque |
| --- | --- | --- |
| PostgreSQL + ORM (Drizzle) | ❌ | Stockage fichiers via l'interface `ProjectRepository` ; un adaptateur Drizzle/Postgres s'y branche sans toucher à l'éditeur |
| Authentification / comptes / permissions | ❌ | Application locale mono-utilisateur, protégée par loopback + anti-CSRF (voir SECURITY.md) |
| shadcn/ui dans l'UI de l'éditeur | ⚠️ partiel | Composants d'UI maison sur Radix (les mêmes primitives que shadcn/ui), pour un style sur mesure |
| dnd-kit | ⚠️ évalué, non retenu | Contrôleur pointer maison : DnD unifié entre bibliothèque, calques et canvas zoomé/transformé (voir ARCHITECTURE.md) |
| Monaco | ⚠️ remplacé | CodeMirror 6 (plus léger, lint intégré) |
| Export des composants liés en composants React | ⚠️ partiel | Les composants liés et leurs variantes fonctionnent dans l'éditeur ; à l'export, chaque copie est écrite en JSX (pas encore de `<Carte variant="…" />` avec props) |
| Vérification visuelle via Claude Code (MCP) | ❌ | `view_page` capture le canvas dans le navigateur : disponible dans l'assistant intégré seulement |
| Composants liés (instances synchronisées) | ❌ | Un composant enregistré est inséré comme copie |
| Rotation sur le canvas | ❌ | `translate`/`scale` disponibles dans les propriétés |
| Rich text dans un élément de texte | ❌ | Utiliser des conteneurs avec plusieurs `span` |
| Classes mobile-first (`md:`) éditables | ❌ | Préservées et rendues, non éditables visuellement |
| Collaboration temps réel | ❌ | |
| Optimisation d'images (redimensionnement, conversion WebP) | ❌ | Les fichiers sont exportés tels quels |
| Thème clair de l'éditeur | ❌ | |
| Interactions au clic (ouvrir/fermer, onglets, menu mobile) | ❌ | Nécessite du JavaScript client : prévu via un petit composant `"use client"` généré |
| Animations 3D (rotateX/Y, perspective) et couleurs animées | ❌ | Les timelines couvrent opacité, déplacement, échelle, rotation, flou |

## Phase 2 — plateforme
1. Adaptateur `DrizzleProjectRepository` (PostgreSQL), migrations, assets sur stockage objet (S3 compatible / disque).
2. Auth (Auth.js, e-mail + OAuth), organisations, rôles (owner / editor / viewer), partage de projets.
3. Historique côté serveur avec diff, restauration fine.
4. Composants liés (master/instances) avec propriétés surchargeables et variantes.
5. Rich text (spans inline éditables), formulaires avec actions configurables.
6. CMS léger (collections) pour le blog et les produits.

## Phase 3 — IA (optionnelle, jamais requise)
1. Couche `ai/` qui produit des **opérations** du modèle (jamais du code brut appliqué en aveugle),
   validées par les mêmes schémas, annulables d'un Ctrl+Z.
2. Génération de sections à partir d'un prompt, adaptation responsive, textes, accessibilité.
3. Fournisseur configurable (local ou API), désactivé par défaut.
4. Outils MCP d'écriture avec confirmation.

## Qualité continue
- CI : typecheck, Vitest, Playwright (`--trace off`), build d'un projet exporté.
- Tests visuels (captures) du canvas vs aperçu pour garantir la parité de rendu.
