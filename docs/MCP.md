# Serveur MCP StudioFlow

`packages/mcp-server` expose les projets StudioFlow via le **Model Context Protocol**
(SDK officiel `@modelcontextprotocol/sdk`, transport **stdio**). Il permet à Claude Code — ou
à tout client MCP — de lire un design et d'en implémenter / faire évoluer le code.

## Sécurité
- **Écriture contrôlée** : les outils d'édition passent par les mêmes fonctions validées par Zod
  que l'assistant de l'éditeur (`core/ai/tools.ts`). Avant chaque modification, une **version**
  est créée (« Avant <outil> (Claude Code) ») et l'enregistrement est refusé si le projet a changé
  entre-temps. `STUDIOFLOW_MCP_READONLY=1` retire tous les outils d'écriture.
- L'éditeur ouvert détecte les modifications (sondage toutes les 2,5 s) et les affiche en direct ;
  Ctrl+Z les annule.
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

Ces outils portent l'annotation `readOnlyHint: true`.

### Outils d'édition (absents si `STUDIOFLOW_MCP_READONLY=1`)

| Outil | Arguments | Effet |
| --- | --- | --- |
| `write_page` | `projectId`, `page`, `code` | Remplace le contenu ; code invalide ou hors périmètre rejeté sans modification |
| `create_page` | `projectId`, `name`, `path?`, `code?`, `seoTitle?`, `seoDescription?` | Nouvelle page |
| `update_page` | `projectId`, `page`, … | Nom, route, SEO |
| `delete_page` | `projectId`, `page` | Supprime (jamais la dernière page) |
| `add_section` | `projectId`, `page`, `block`, `position?` | Ajoute un bloc de la bibliothèque |
| `set_design_tokens` | `projectId`, `colors?`, `fonts?` | Couleurs (hex) et polices |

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
