#!/usr/bin/env bash
set -euo pipefail
name=fleetcore-agent-foundation-backend
volume=fleetcore-agent-foundation-data
image=ghcr.io/convex/convex-backend@sha256:d4e012c68640830310139632481f8d1c1915bdf66de5c3a594a99799eab51679
if docker container inspect "$name" >/dev/null 2>&1; then
  [[ "$(docker inspect -f '{{index .Config.Labels "fleetcore.purpose"}}' "$name")" == agent-foundation-synthetic ]] || { echo 'Unexpected container identity.' >&2; exit 1; }
  docker start "$name" >/dev/null
else
  if docker volume inspect "$volume" >/dev/null 2>&1; then
    [[ "$(docker volume inspect -f '{{index .Labels "fleetcore.purpose"}}' "$volume")" == agent-foundation-synthetic ]] || { echo 'Unexpected volume identity.' >&2; exit 1; }
  else
    docker volume create --label fleetcore.purpose=agent-foundation-synthetic "$volume" >/dev/null
  fi
  secret="$(openssl rand -hex 32)"
  docker run -d --name "$name" --label fleetcore.purpose=agent-foundation-synthetic --restart unless-stopped --init \
    --memory 1g --cpus 2 --security-opt no-new-privileges:true \
    -p 127.0.0.1:3520:3210 -p 127.0.0.1:3521:3211 -v "$volume:/convex/data" \
    -e INSTANCE_NAME=fleetcore-agent-development -e INSTANCE_SECRET="$secret" \
    -e CONVEX_CLOUD_ORIGIN=http://127.0.0.1:3520 -e CONVEX_SITE_ORIGIN=http://127.0.0.1:3521 \
    -e DISABLE_BEACON=true --log-opt max-size=10m --log-opt max-file=2 "$image" >/dev/null
fi
for attempt in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:3520/version >/dev/null; then echo 'Synthetic-only backend ready on 127.0.0.1:3520.'; exit 0; fi
  sleep 1
done
echo 'Local backend startup timed out.' >&2
exit 1
