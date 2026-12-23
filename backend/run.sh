#!/usr/bin/env bash
set -e

# Auto-start Redis if available and not yet running
if timeout 1 bash -c 'cat < /dev/null > /dev/tcp/127.0.0.1/6379' 2>/dev/null; then
    echo "[INFO] Redis is active on port 6379."
else
    if command -v redis-server >/dev/null 2>&1; then
        echo "[INFO] Starting local redis-server in background..."
        redis-server --daemonize yes
        sleep 0.5
    elif command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
        echo "[INFO] Starting Redis via Docker container kv-redis..."
        docker start kv-redis 2>/dev/null || docker run -d --name kv-redis -p 6379:6379 --restart unless-stopped redis:alpine 2>/dev/null
        sleep 0.5
    else
        echo "[NOTICE] Redis is not running locally. Starting Backend in direct DB mode."
        echo "[TIP] To enable 1ms Redis caching, run: sudo apt-get install -y redis-server"
    fi
fi

echo "Starting AutoParts Core API on port 8080..."
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
"$DIR/../.tools/bin/go" run ./cmd/api
