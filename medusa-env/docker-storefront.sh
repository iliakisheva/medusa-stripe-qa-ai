#!/usr/bin/env bash
# Entrypoint of the `storefront` service in docker-compose.yml (profile "storefront").
# Runs the Medusa Next.js Starter in a Linux container (same reason as docker-medusa.sh:
# Next.js loads native SWC binaries that Windows Smart App Control blocks).
# medusa-env/storefront is mounted at /storefront; node_modules and .next live in Docker volumes.
# Needs medusa-env/storefront and its .env.local, which `setup-storefront.sh --prepare-only` creates.
set -euo pipefail
cd /storefront

if [ ! -f node_modules/.installed ]; then
  npm install
  touch node_modules/.installed
fi

# A production build instead of `next dev`: dev mode compiles each page on its first visit,
# which makes the first UI test slow. The build needs the backend, so it runs at start-up.
npm run build
exec npm run start
