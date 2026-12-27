#!/usr/bin/env bash
set -eu
bash scripts/db.sh
npm run extension
npm run build
node --import tsx src/worker.ts &
worker=$!
trap 'kill "$worker" 2>/dev/null || true' EXIT
node --import tsx scripts/serve.ts
