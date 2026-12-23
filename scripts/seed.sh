#!/usr/bin/env bash
# Backs up every table to JSON, then runs the idempotent seed. Safe to re-run.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT/backend"
GO="$ROOT/.tools/bin/go"
"$GO" run ./cmd/dbbackup "$ROOT/.agents/backups"
"$GO" run ./cmd/seed
