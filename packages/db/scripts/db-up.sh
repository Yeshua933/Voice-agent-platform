#!/usr/bin/env bash
# Start the local Postgres 17 container (Podman), bound to 127.0.0.1 only.
# Idempotent: creates the container on first run, starts it if stopped, then waits until ready.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
if [[ -f "$ROOT/.env" ]]; then
  set -a; source "$ROOT/.env"; set +a
fi

NAME="${POSTGRES_CONTAINER:-vap-postgres}"
PORT="${POSTGRES_PORT:-5433}"
USER_NAME="${POSTGRES_USER:-vap_owner}"
PASSWORD="${POSTGRES_PASSWORD:-vap-local-dev-only}"

if ! podman container exists "$NAME"; then
  podman run -d --name "$NAME" \
    -p "127.0.0.1:${PORT}:5432" \
    -e POSTGRES_USER="$USER_NAME" \
    -e POSTGRES_PASSWORD="$PASSWORD" \
    -e POSTGRES_DB=postgres \
    -v vap-pgdata:/var/lib/postgresql/data \
    docker.io/library/postgres:17 >/dev/null
  echo "Created container $NAME on 127.0.0.1:${PORT}."
elif [[ "$(podman inspect -f '{{.State.Running}}' "$NAME")" != "true" ]]; then
  podman start "$NAME" >/dev/null
  echo "Started container $NAME."
fi

for _ in $(seq 1 60); do
  # Check over TCP: during first-run init the image runs a temporary socket-only server.
  if podman exec "$NAME" pg_isready -h 127.0.0.1 -U "$USER_NAME" -d postgres -q 2>/dev/null; then
    echo "Postgres is ready on 127.0.0.1:${PORT}."
    exit 0
  fi
  sleep 0.5
done
echo "Postgres did not become ready in 30 s. See: podman logs $NAME" >&2
exit 1
