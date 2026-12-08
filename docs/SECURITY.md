# Sécurité

StudioFlow tourne soit en **local** (mono-utilisateur, lié à `127.0.0.1`, sans compte), soit sur un
**serveur / homelab** (`STUDIOFLOW_ALLOW_REMOTE=1`, comptes obligatoires). Le modèle de menace
couvre : un site web malveillant ouvert dans le même navigateur, une personne du réseau sans
compte, un fichier importé ou uploadé malveillant, et du code de page arbitraire.

| Risque | Protection |
| --- | --- |
| Accès réseau à l'API locale | Serveur lié à `127.0.0.1` ; `guard()` (`lib/server/guard.ts`, appelé par `src/proxy.ts`) refuse tout en-tête `Host` non loopback (anti DNS-rebinding), sauf `STUDIOFLOW_ALLOW_REMOTE=1` |
| Comptes | Dès qu'un compte existe ou en mode réseau, toute page et toute API exigent une session (sauf connexion, installation, `/api/health`, flux de mise à jour de l'app de bureau). Mots de passe hachés avec scrypt (sel aléatoire, comparaison à temps constant, hash factice si l'utilisateur n'existe pas), 8 caractères min. ; fichier `settings/users.json` en 0600 |
| Sessions | Cookie `sf_session` signé HMAC-SHA256 (secret `STUDIOFLOW_SESSION_SECRET` ou fichier 0600), `HttpOnly`, `SameSite=Lax`, `Secure` derrière HTTPS, 30 jours ; changer son mot de passe révoque les autres sessions (`sessionVersion`) |
| Premier compte | En mode réseau, créer l'administrateur exige le **code d'installation** affiché dans les logs du serveur (supprimé ensuite) ; comparaison à temps constant + limitation |
| Force brute | Connexion et code d'installation : 5 essais libres puis attente doublée à chaque échec (30 s → 15 min) par IP et identifiant |
| Rôles | *Administrateur* : utilisateurs, clé Claude, versions de l'app de bureau. *Éditeur* : projets. Le dernier administrateur ne peut être ni supprimé ni rétrogradé |
| Aperçu et assets | L'iframe d'aperçu (origine opaque, sans cookie) charge les images avec un jeton `?k=` signé, limité à un projet, à la lecture et à 12 h |
| Présence (curseurs) | Flux SSE réservé aux personnes connectées ; seuls page, position du curseur, sélection et largeur d'écran circulent, en mémoire, jamais enregistrés |
| Gros envois | Next.js tronque à 10 Mo le corps des requêtes qui passent par le proxy : les routes d'envoi (assistant, assets, versions de l'app) sont exclues du matcher et appellent `guard()` elles-mêmes |
| Versions de l'app de bureau | Publication réservée aux administrateurs ; noms de fichiers en liste blanche (installateurs electron-builder, `latest*.yml`), version du `.yml` contrôlée, écriture en flux, 1 Go max par fichier. Le flux `/api/desktop/updates/` est public et ne contient que les installateurs |
| Application de bureau | Electron avec `contextIsolation`, `sandbox`, sans `nodeIntegration` ; `window.studioflowDesktop` exposé à la seule fenêtre principale, chaque appel IPC vérifié contre l'origine du serveur choisi ; les autres sites s'ouvrent dans le navigateur |
| Bibliothèques | Import uniquement depuis un projet marqué bibliothèque ; images copiées par le serveur sous des noms générés ; couleurs et animations du projet jamais écrasées |
| CSRF depuis un autre site | Les requêtes d'écriture (`POST/PUT/DELETE`) doivent venir de la même origine (`Origin` / `Sec-Fetch-Site`) |
| Traversée de chemin | Tous les ids sont validés par `ID_RE` (`[A-Za-z0-9_-]{1,64}`) ; les noms de fichiers d'assets sont générés par le serveur et validés par regex |
| JSON importé malformé ou hostile | Validation Zod complète, migrations, contrôle d'intégrité de l'arbre (cycles, orphelins, références), limite de 10 Mo |
| Upload malveillant | Liste blanche d'extensions, contrôle MIME **et** signature binaire, SVG refusé s'il contient script, `on*`, `javascript:`, `foreignObject`, `<!ENTITY`, `iframe/embed/object`, liens externes ; taille max par type |
| Assets servis | `Content-Security-Policy: default-src 'none'; …; sandbox`, `X-Content-Type-Options: nosniff` |
| XSS via liens / images | `sanitizeUrl` : seuls `http(s)`, `mailto:`, `tel:`, `#`, chemins relatifs ; `target=_blank` ⇒ `rel="noopener noreferrer"` |
| Code de page arbitraire | Jamais exécuté dans l'éditeur : il est parsé (Babel AST), jamais évalué. Le code hors périmètre est stocké comme texte |
| Aperçu | iframe `sandbox="allow-scripts"` (origine opaque, sans accès aux cookies/API de l'éditeur), messages `postMessage` filtrés |
| Serveur MCP | Écritures uniquement via `ProjectRepository` et les outils validés par Zod, version créée avant chaque modification, contrôle de concurrence ; mode lecture seule `STUDIOFLOW_MCP_READONLY=1` |
| Clé d'API Anthropic | Variable `ANTHROPIC_API_KEY` ou fichier `<données>/settings/anthropic.json` (mode 0600), validée avant enregistrement, jamais renvoyée au navigateur (seul un masque l'est), jamais incluse dans les exports |
| Assistant Claude | Route `/api/ai/chat` soumise à l'anti-CSRF ; les sorties de Claude passent par les mêmes schémas, parseur et `sanitizeUrl` que l'éditeur, et sont appliquées comme des actions annulables |
| Images envoyées à Claude | Types `png/jpeg/webp/gif` uniquement, base64 validé, 5 Mo max par image, 8 images max par message, corps limité à 60 Mo ; les captures ne contiennent que le rendu du canvas. Images et captures sont envoyées à l'API Anthropic avec la conversation |
| En-têtes | `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: same-origin`, `X-Content-Type-Options: nosniff`, en-tête `X-Powered-By` retiré |

## Limites connues
- Pas de permissions par projet : toute personne connectée voit et modifie tous les projets.
- Pas de HTTPS intégré : sur un réseau non maîtrisé, passer par Tailscale ou un reverse proxy HTTPS
  (voir HOMELAB.md). Ne pas exposer le port 3000 directement sur Internet.
- Le dossier de données n'est pas chiffré.
- L'application de bureau n'est pas signée (avertissement SmartScreen / Gatekeeper ; mise à jour
  automatique indisponible sur macOS sans signature).

Signaler une vulnérabilité : ouvrir une issue privée (security advisory) sur le dépôt.
