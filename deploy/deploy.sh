#!/usr/bin/env bash
# Pull an image and restart the stack. Runs on the Lightsail host (self-hosted runner or by hand):
#   deploy/deploy.sh ghcr.io/yeshua933/voice-agent-platform:<sha>
set -euo pipefail
IMAGE="${1:?usage: deploy.sh <image>}"
DEPLOY_PATH="${DEPLOY_PATH:-/opt/voice-agent-platform}"
SRC="$(cd "$(dirname "$0")" && pwd)"

test -f "$DEPLOY_PATH/.env" || { echo "Missing $DEPLOY_PATH/.env"; exit 1; }
install -m 0644 "$SRC/docker-compose.prod.yml" "$DEPLOY_PATH/docker-compose.prod.yml"
cd "$DEPLOY_PATH"
export VAP_IMAGE="$IMAGE"
docker pull "$IMAGE"
docker compose -f docker-compose.prod.yml up -d --remove-orphans
echo "$IMAGE" > .deployed-image

for _ in $(seq 1 30); do
  if docker compose -f docker-compose.prod.yml exec -T agent node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then
    echo "Agent healthy: $IMAGE"; exit 0
  fi
  sleep 2
done
echo "Agent did not become healthy"; docker compose -f docker-compose.prod.yml logs --tail 50 agent; exit 1
