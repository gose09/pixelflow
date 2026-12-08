# Sécurité

StudioFlow V1 est une application **locale, mono-utilisateur**. Le modèle de menace couvre
surtout : un site web malveillant ouvert dans le même navigateur, un fichier importé ou
uploadé malveillant, et du code de page arbitraire.

| Risque | Protection |
| --- | --- |
| Accès réseau à l'API locale | Serveur lié à `127.0.0.1` ; `src/proxy.ts` refuse tout en-tête `Host` non loopback (anti DNS-rebinding), sauf `STUDIOFLOW_ALLOW_REMOTE=1` |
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
- Pas d'authentification : ne pas exposer l'application sur un réseau (`STUDIOFLOW_ALLOW_REMOTE`
  est réservé à un usage derrière un proxy authentifié). L'authentification est prévue en phase 2.
- Le dossier de données n'est pas chiffré.

Signaler une vulnérabilité : ouvrir une issue privée (security advisory) sur le dépôt.
