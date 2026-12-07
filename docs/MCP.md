# Serveur MCP StudioFlow

`packages/mcp-server` expose les projets StudioFlow via le **Model Context Protocol**
(SDK officiel `@modelcontextprotocol/sdk`, transport **stdio**). Il permet à Claude Code — ou
à tout client MCP — de lire un design et d'en implémenter / faire évoluer le code.

## Sécurité
- **Lecture seule** : aucun outil ne modifie un projet ni n'écrit sur le disque (`export_project`
  renvoie les fichiers dans la réponse).
- **Aucun accès arbitraire au système de fichiers** : toutes les lectures passent par
  `ProjectRepository`, limité au dossier de données ; chaque id est validé (`ID_RE`).
- Les erreurs attendues (projet inconnu, id invalide) sont renvoyées comme erreurs d'outil.
- Les fichiers binaires (images, polices) ne sont jamais inclus : seuls leurs chemins et tailles.

## Connexion à Claude Code

Le serveur lit le même dossier que le studio : `~/.studioflow/data`, ou `STUDIOFLOW_DATA_DIR`.

```bash
claude mcp add studioflow -- pnpm -s --dir /chemin/absolu/vers/pixelflow mcp
```

Avec un dossier de données personnalisé :

```bash
claude mcp add studioflow -e STUDIOFLOW_DATA_DIR=/chemin/donnees -- pnpm -s --dir /chemin/absolu/vers/pixelflow mcp
```

Ou dans le `.mcp.json` d'un projet (portée projet, partageable) :

```json
{
  "mcpServers": {
    "studioflow": {
      "command": "pnpm",
      "args": ["-s", "--dir", "/chemin/absolu/vers/pixelflow", "mcp"],
      "env": { "STUDIOFLOW_DATA_DIR": "/chemin/donnees" }
    }
  }
}
```

`-s` (silencieux) est important : stdout est le canal du protocole, pnpm ne doit rien y écrire.
Les journaux du serveur vont sur stderr. Vérifier avec `claude mcp list`, puis dans Claude Code
`/mcp`. Exemple de demande : *« Avec le serveur studioflow, implémente la page d'accueil du
projet Agence Nova dans ce dépôt Next.js. »*

Test manuel avec l'inspecteur MCP :

```bash
npx @modelcontextprotocol/inspector pnpm -s --dir /chemin/absolu/vers/pixelflow mcp
```

## Outils

| Outil | Arguments | Résultat |
| --- | --- | --- |
| `list_projects` | — | id, nom, nombre de pages, dates |
| `get_project` | `projectId` | Réglages, breakpoints, tokens, pages, nombre d'assets, composants |
| `list_pages` | `projectId` | Pages : route, accueil, SEO, nombre d'éléments, code personnalisé |
| `get_page` | `projectId`, `pageId` (id **ou** route) | Métadonnées + code React/Tailwind généré (identique à l'export) |
| `get_component_tree` | `projectId`, `pageId`, `maxDepth?` | Arbre : id, type, nom, balise, classes, texte |
| `get_component_properties` | `projectId`, `pageId`, `nodeId` | Props, styles base/hover/responsive, animation, classes, JSX |
| `get_design_tokens` | `projectId` | Couleurs et polices + utilitaires Tailwind correspondants |
| `get_assets` | `projectId` | Assets (dossier, taille, dimensions, URL exportée) |
| `get_responsive_settings` | `projectId` | Stratégie desktop-first, breakpoints et variantes `max-*` |
| `export_project` | `projectId`, `format` = `nextjs` \| `json` | Fichiers texte du projet Next.js (+ liste des binaires) ou document JSON versionné |
| `get_project_instructions` | `projectId` | Guide Markdown d'implémentation pour un agent |

Tous les outils portent l'annotation `readOnlyHint: true`.

## Ressources

| URI | Type | Contenu |
| --- | --- | --- |
| `studioflow://projects` | JSON | Liste des projets |
| `studioflow://project/{projectId}` | JSON | Export JSON versionné du projet |
| `studioflow://project/{projectId}/page/{pageId}` | TSX | Code généré de la page |
| `studioflow://project/{projectId}/instructions` | Markdown | Guide d'implémentation |

## Développement

```bash
pnpm vitest run packages/mcp-server
```

Les tests connectent un vrai client MCP au serveur via `InMemoryTransport`.
Pour ajouter un outil : `registerTool` dans `src/server.ts`, avec un schéma Zod d'entrée,
`annotations: ro`, et un test.

## Évolutions prévues
Outils d'écriture (créer une page, modifier des propriétés) **désactivés par défaut**, protégés
par une confirmation explicite et passant par les mêmes opérations validées que l'éditeur ;
transport HTTP authentifié. Voir [ROADMAP.md](ROADMAP.md).
