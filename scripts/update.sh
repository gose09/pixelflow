#!/usr/bin/env sh
# Met à jour StudioFlow sur le homelab : récupère le code, reconstruit l'image, redémarre.
# Les données (volume studioflow-data) sont conservées.
set -eu
cd "$(dirname "$0")/.."
git pull --ff-only
export STUDIOFLOW_VERSION="$(git rev-parse --short HEAD)"
docker compose build
docker compose up -d
docker image prune -f >/dev/null 2>&1 || true
echo "StudioFlow $STUDIOFLOW_VERSION est à jour."
