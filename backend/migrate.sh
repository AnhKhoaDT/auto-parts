#!/usr/bin/env bash
set -e

# Load environment variables without printing secrets
if [ -f .env ]; then
  export $(grep -v '^#' .env | xargs)
fi

echo "Running migrations with Goose..."
GOOSE="$(dirname "$0")/../.tools/bin/goose"
[ -x "$GOOSE" ] || GOOSE=goose
"$GOOSE" -dir db/migrations postgres "$DATABASE_URL" up
