# Application de bureau

`apps/desktop` est une application Electron : une fenêtre StudioFlow connectée à **ton serveur**
(homelab). Le design, les projets et les comptes restent sur le serveur ; l'application apporte une
vraie fenêtre, une icône, des raccourcis système et les **mises à jour intégrées**.

## Comment ça marche

1. Au premier lancement, l'application demande l'adresse du serveur (`http://192.168.1.20:3000`,
   nom Tailscale ou domaine). Elle vérifie `/api/health` puis l'enregistre.
2. Sur le serveur, la page **Application de bureau** (`/telechargements`, lien sur l'accueil) liste
   les versions publiées avec un bouton de téléchargement par système, et permet aux administrateurs
   de publier une nouvelle version.
3. L'application interroge `<serveur>/api/desktop/updates/latest*.yml` au démarrage puis toutes les
   4 heures (menu **Fichier → Rechercher des mises à jour** pour forcer). Si une version plus récente
   existe, un bouton **Nouvelle mise à jour** apparaît en haut de l'écran : un clic la télécharge, un
   second (**Redémarrer pour mettre à jour**) l'installe et relance l'application.

## Construire

```bash
cd apps/desktop
npm install          # télécharge Electron (hors du workspace pnpm : le serveur n'en a pas besoin)
npm start            # lance en développement (les mises à jour sont désactivées dans ce mode)
npm run dist         # construit pour le système courant → apps/desktop/release/
```

Chaque système se construit sur lui-même (`.exe` sur Windows, `.dmg`/`.zip` sur macOS,
`.AppImage`/`.deb` sur Linux). Le plus simple : le workflow GitHub **Application de bureau**
construit les trois. Pousse un tag :

```bash
git tag desktop-v0.3.0
git push origin desktop-v0.3.0
```

puis télécharge les artefacts du run (onglet Actions).

## Publier une version sur le homelab

- **Depuis le navigateur** : page **Application de bureau** → **Publier une version**, glisse tous
  les fichiers (installateurs + `latest*.yml`), la version est détectée, clique sur **Publier**.
- **En ligne de commande** :
  ```bash
  node scripts/publish-desktop.mjs --server http://homelab:3000 --user admin --dir apps/desktop/release --notes "Nouveautés…"
  ```
  (mot de passe demandé, ou variable `STUDIOFLOW_PASSWORD`).

Les installateurs sont envoyés avant les `latest*.yml` : les applications ne voient la nouvelle
version qu'une fois tous ses fichiers en ligne. Les fichiers sont stockés dans
`/data/desktop/updates/` (volume Docker) ; supprimer une version depuis la page retire ses fichiers.

## Bon à savoir

| Système | Installation | Mise à jour intégrée |
| --- | --- | --- |
| Windows | `StudioFlow-Setup-x.y.z.exe` (avertissement SmartScreen tant que l'app n'est pas signée) | Oui |
| Linux | `.AppImage` (rendre exécutable) ou `.deb` | Oui pour l'AppImage ; le `.deb` se met à jour en réinstallant |
| macOS | `.dmg` (clic droit → Ouvrir la première fois, app non signée) | Seulement si l'app est signée et notarisée (compte Apple Developer) ; sinon télécharger la nouvelle version depuis la page |

- Le flux de mise à jour (`/api/desktop/updates/…`) est public : il ne contient que les
  installateurs. Tout le reste (projets, page de téléchargement, publication) demande une connexion.
- L'application n'expose à la page que `window.studioflowDesktop` (version, état et actions de mise
  à jour), seulement pour l'origine du serveur configuré, et jamais à l'iframe d'aperçu.
- Les liens vers d'autres sites s'ouvrent dans le navigateur par défaut.
