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
| Serveur MCP | Lecture seule, aucun accès au système de fichiers hors du dépôt de projets, ids validés, aucune écriture disque |
| En-têtes | `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: same-origin`, `X-Content-Type-Options: nosniff`, en-tête `X-Powered-By` retiré |

## Limites connues
- Pas d'authentification : ne pas exposer l'application sur un réseau (`STUDIOFLOW_ALLOW_REMOTE`
  est réservé à un usage derrière un proxy authentifié). L'authentification est prévue en phase 2.
- Le dossier de données n'est pas chiffré.

Signaler une vulnérabilité : ouvrir une issue privée (security advisory) sur le dépôt.
