# Roadmap et limites connues

## V1 — livrée (ce dépôt)
Éditeur visuel complet en local : canvas HTML/CSS réel, panneau de propriétés, calques,
bibliothèque de composants, assets, pages + SEO, responsive desktop-first, animations façon Webflow (timelines à keyframes, déclencheurs, cascade), interface en français,
code React/Tailwind en temps réel avec synchronisation bidirectionnelle, aperçu sandboxé,
autosave + versions, export JSON et Next.js (composants liés ⇒ composants React à props), assistant Claude intégré
(vision, reproduction d'image, critique design), serveur MCP (lecture + édition), composants liés avec variantes,
bibliothèques partagées entre projets, comptes et présence en direct, image Docker pour homelab, application de
bureau avec mises à jour, tests unitaires/intégration/E2E. Détails : [README](../README.md).

## Non implémenté en V1 (volontairement)

| Élément du cahier des charges | État | Remarque |
| --- | --- | --- |
| PostgreSQL + ORM (Drizzle) | ❌ | Stockage fichiers via l'interface `ProjectRepository` ; un adaptateur Drizzle/Postgres s'y branche sans toucher à l'éditeur |
| Authentification / comptes / permissions | ⚠️ partiel | Comptes, mots de passe, rôles administrateur / éditeur / client, accès par projet pour les clients (lecture en direct ou édition). Pas de connexion OAuth, pas de restriction par projet pour les éditeurs de l'équipe |
| Formulaires | ⚠️ partiel | Envoi vers StudioFlow (réponses, CSV, webhook) ou une URL. Pas encore : notification par e-mail, captcha, envoi de fichiers, message de confirmation sans quitter la page |
| Publication / hébergement du site | ⚠️ partiel | Publication par SFTP (HTML + CSS) chez l'hébergeur du client. Pas encore : FTP simple, Cloudflare Pages, hébergement par le serveur StudioFlow lui-même, retour à une publication précédente (restaurer une version puis republier) |
| shadcn/ui dans l'UI de l'éditeur | ⚠️ partiel | Composants d'UI maison sur Radix (les mêmes primitives que shadcn/ui), pour un style sur mesure |
| dnd-kit | ⚠️ évalué, non retenu | Contrôleur pointer maison : DnD unifié entre bibliothèque, calques et canvas zoomé/transformé (voir ARCHITECTURE.md) |
| Monaco | ⚠️ remplacé | CodeMirror 6 (plus léger, lint intégré) |
| Vérification visuelle via Claude Code (MCP) | ❌ | `view_page` capture le canvas dans le navigateur : disponible dans l'assistant intégré seulement |
| Rotation sur le canvas | ❌ | `translate`/`scale` disponibles dans les propriétés |
| Rich text dans un élément de texte | ❌ | Utiliser des conteneurs avec plusieurs `span` |
| Classes mobile-first (`md:`) éditables | ❌ | Préservées et rendues, non éditables visuellement |
| Collaboration temps réel | ⚠️ partiel | Présence, curseurs et sélections en direct, rechargement immédiat des enregistrements des autres. Pas de co-édition fusionnée (CRDT) : deux personnes qui modifient en même temps sont départagées par la détection de conflit |
| Bibliothèques | ⚠️ partiel | Copie à sens unique (bibliothèque ⇒ projets) ; une mise à jour remplace les modifications locales de la partie partagée ; les fichiers de polices ne sont pas copiés |
| Mise à jour auto de l'app de bureau sur macOS | ❌ | Nécessite une app signée et notarisée (compte Apple Developer) ; Windows et Linux (AppImage) fonctionnent |
| Librairies npm dans le code des pages | ❌ | Seuls React, Tailwind et lucide-react sont pris en charge par la synchronisation design ⇄ code |
| Optimisation d'images (redimensionnement, conversion WebP) | ❌ | Les fichiers sont exportés tels quels |
| Thème clair de l'éditeur | ❌ | |
| Interactions au clic | ⚠️ partiel | Afficher, masquer, basculer, onglets (`data-sf-action`/`data-sf-target` + `hidden`, petit script commun à tous les langages). Pas encore : états visuels de l'élément cliqué (onglet actif stylé, chevron qui pivote) éditables visuellement, ni de modales avec fond |
| Scènes 3D | ⚠️ partiel | Formes, couleur, rotation, modèles `.glb` ; orientables à la souris. Pas encore : lumières, matériaux et caméra réglables, animation au scroll, plusieurs objets par scène. Dans l'aperçu, un `.glb` importé ne se charge que sans comptes (l'aperçu isolé n'envoie pas le cookie de session) ; canvas et exports non concernés |
| Modèles de site | ✅ | 5 sites complets + « Enregistrer comme modèle ». Pas encore : partager un modèle entre plusieurs serveurs (passer par l'export / import JSON) |
| Animations 3D (rotateX/Y, perspective) et couleurs animées | ❌ | Les timelines couvrent opacité, déplacement, échelle, rotation, flou |
| Édition du code en Vue / Svelte / Astro / SolidJS / Angular / HTML | ❌ | Ces langages sont générés à sens unique (lecture seule) ; seul React + Tailwind est ré-analysé vers le design |
| Composants dans les langages autres que React | ⚠️ partiel | Vue, Svelte, Astro et SolidJS : fichiers séparés (props de contenu + `variant`, sections nommées). HTML, Angular et React + CSS Modules : composants écrits en ligne. Les pages en code React personnalisé n'existent qu'en React + Tailwind |
| HTML + Tailwind en production | ⚠️ partiel | Tailwind est chargé par CDN (`@tailwindcss/browser`) : idéal pour un site simple, à compiler avec `@tailwindcss/cli` pour la production |

## Phase 2 — plateforme
1. Adaptateur `DrizzleProjectRepository` (PostgreSQL), migrations, assets sur stockage objet (S3 compatible / disque).
2. OAuth, organisations, permissions par projet (owner / editor / viewer), partage de projets.
3. Historique côté serveur avec diff, restauration fine.
4. Co-édition fusionnée (CRDT) au-dessus de la présence existante.
5. Rich text (spans inline éditables).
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
