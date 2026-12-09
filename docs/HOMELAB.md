# StudioFlow sur un homelab

StudioFlow tourne dans un seul conteneur Docker. Toutes les données (projets, images, versions,
comptes, clé Claude, versions de l'application de bureau) vivent dans le volume `/data`.

## Installation

Prérequis : Docker + Docker Compose, et `git`.

```bash
git clone https://github.com/gose09/pixelflow.git studioflow
cd studioflow
docker compose up -d --build
```

La première construction prend quelques minutes. Ensuite :

1. Récupérez le **code d'installation** affiché au démarrage :
   ```bash
   docker compose logs studioflow | grep "Code d'installation"
   ```
2. Ouvrez `http://<ip-du-homelab>:3000` : vous êtes redirigé vers **Créer le compte administrateur**.
   Saisissez votre nom, identifiant, mot de passe (8 caractères min.) et le code.
3. Ajoutez d'autres personnes depuis le menu du compte → **Utilisateurs** (rôle *Éditeur* ou *Administrateur*).

Le code d'installation ne sert qu'une fois : il est supprimé dès que le premier compte existe.

## Mettre à jour

```bash
./scripts/update.sh
```

Le script fait `git pull`, reconstruit l'image avec le numéro de version (commit), redémarre le
conteneur et nettoie les anciennes images. Les données du volume sont conservées.
La version en cours est visible sur `http://<homelab>:3000/api/health`.

## Clé Claude

Soit depuis l'interface (**Assistant → Connecter Claude**, réservé aux administrateurs), soit via
l'environnement : décommentez `ANTHROPIC_API_KEY` dans `docker-compose.yml` (ou placez-la dans un
fichier `.env` à côté : `ANTHROPIC_API_KEY=sk-ant-…`). La clé ne quitte jamais le serveur.

## Accès depuis l'extérieur

Ne publiez pas le port 3000 directement sur Internet. Deux options simples :

- **Tailscale** (recommandé) : installez Tailscale sur le homelab et vos appareils, puis ouvrez
  `http://<nom-tailscale>:3000`. Rien à ouvrir sur la box.
- **Reverse proxy HTTPS** (Caddy, Traefik, Nginx Proxy Manager) devant le port 3000. Le proxy doit
  transmettre `Host` et `X-Forwarded-Proto` ; le cookie de session passe alors en `Secure`.
  Exemple Caddy :
  ```
  studio.mondomaine.fr {
    reverse_proxy 127.0.0.1:3000
  }
  ```
  Le flux de présence (curseurs en direct) utilise des Server-Sent Events : désactivez la mise en
  tampon si votre proxy en fait (Nginx : `proxy_buffering off;` sur `/api/projects/`).

## Montrer le site à vos clients, en direct

1. Exposez StudioFlow avec un **reverse proxy HTTPS** (ci-dessus) : vos clients n'ont pas Tailscale.
2. Sur l'accueil, menu **⋯ → Partager…** d'un projet (ou bouton **Partager** dans l'éditeur) :
   - **Créer le lien** invite un nouveau client sur ce projet (il choisit son identifiant et son mot de passe) ;
   - un compte client existant reçoit l'accès **Voit le site en direct** ou **Peut modifier**.
3. Le client ouvre `https://studio.mondomaine.fr/voir/<projet>` : le site tel que ses visiteurs le verront,
   mis à jour à chaque enregistrement de votre équipe. Il ne voit aucun autre projet.

**Lien d'aperçu public** (sans compte) : bouton **Partager → Créer un lien**. Le lien `/p/<jeton>` montre
le site en direct à n'importe qui ; choisissez sa durée et révoquez-le quand vous voulez.

**Publier chez l'hébergeur du client** : bouton **Publier** dans l'éditeur, puis serveur SFTP, identifiant,
mot de passe (ou clé SSH) et dossier du site (`www` chez OVH). **Enregistrer et tester** mémorise l'empreinte
du serveur ; si elle change un jour, la publication est bloquée jusqu'à ce que vous l'acceptiez. Le serveur
StudioFlow doit pouvoir sortir vers le port SFTP de l'hébergeur (22 en général).

**Formulaires** : réglez un formulaire sur **Envoi : StudioFlow** (panneau Design → Formulaire). Le site publié
envoie alors les réponses à `https://studio.mondomaine.fr/api/f/<projet>` : cette adresse doit être joignable
depuis Internet (seule route d'écriture ouverte sans compte, limitée en taille et en débit). Réponses dans
**Voir les réponses** (export CSV) et, si vous voulez, vers un webhook. Avec Nginx, autorisez aussi `/api/f/`.

## Sauvegarde

```bash
docker run --rm -v studioflow_studioflow-data:/data -v "$PWD":/backup busybox \
  tar czf /backup/studioflow-$(date +%F).tar.gz -C /data .
```

Restauration : même commande avec `tar xzf` vers un volume vide. Chaque projet a en plus son
historique de versions intégré (menu **Versions** dans l'éditeur).

## Variables utiles

| Variable | Rôle |
| --- | --- |
| `STUDIOFLOW_ALLOW_REMOTE=1` | Accepte les connexions réseau (obligatoire en conteneur, active les comptes). |
| `STUDIOFLOW_DATA_DIR` | Dossier des données (`/data` dans l'image). |
| `STUDIOFLOW_SESSION_SECRET` | Secret des cookies de session (sinon généré dans `/data/settings`). |
| `ANTHROPIC_API_KEY` | Clé Claude côté serveur (facultatif). |
| `STUDIOFLOW_VERSION` | Numéro affiché par `/api/health` (posé par `scripts/update.sh`). |
