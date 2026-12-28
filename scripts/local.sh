#!/usr/bin/env bash
set -eu
export NODE_OPTIONS="${NODE_OPTIONS:-} --network-family-autoselection-attempt-timeout=3000"
bash scripts/db.sh
npm run extension
npm run build
node --import tsx src/worker.ts &
worker=$!
node --import tsx scripts/serve.ts &
web=$!
trap 'kill "$worker" "$web" 2>/dev/null || true' EXIT
# A supervisor can restart the whole service if either process exits.
wait -n "$worker" "$web"
