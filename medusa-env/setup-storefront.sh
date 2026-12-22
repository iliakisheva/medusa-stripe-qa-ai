#!/usr/bin/env bash
# Installs the Medusa Next.js Starter storefront (needed only for UI tests).
# Requires the backend to be running, and env vars:
#   STRIPE_PUBLISHABLE_KEY (pk_test_...), MEDUSA_ADMIN_EMAIL, MEDUSA_ADMIN_PASSWORD
# --prepare-only: clone and write .env.local, then stop. Used before running the storefront
# in Docker (`npm run storefront:up`), where the install happens in the container.
set -euo pipefail

PREPARE_ONLY=false
[ "${1:-}" = "--prepare-only" ] && PREPARE_ONLY=true

HERE="$(cd "$(dirname "$0")" && pwd)"
SF="$HERE/storefront"
: "${STRIPE_PUBLISHABLE_KEY:?set STRIPE_PUBLISHABLE_KEY (pk_test_...)}"

if [ ! -d "$SF" ]; then
  git clone --depth 1 https://github.com/medusajs/nextjs-starter-medusa.git "$SF"
fi

PUBLISHABLE_KEY="$(node "$HERE/get-publishable-key.mjs")"

cat > "$SF/.env.local" <<EOF
MEDUSA_BACKEND_URL=http://localhost:9000
NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY=$PUBLISHABLE_KEY
NEXT_PUBLIC_BASE_URL=http://localhost:8000
NEXT_PUBLIC_DEFAULT_REGION=${STOREFRONT_COUNTRY:-dk}
NEXT_PUBLIC_STRIPE_KEY=$STRIPE_PUBLISHABLE_KEY
REVALIDATE_SECRET=supersecret
EOF

if [ "$PREPARE_ONLY" = true ]; then
  echo "Storefront prepared. Start it in Docker with: npm run storefront:up"
  exit 0
fi

cd "$SF"
npm install
echo "Storefront ready. Start it with: (cd medusa-env/storefront && npm run dev)"
