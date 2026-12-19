#!/usr/bin/env bash
# Installs and seeds the Medusa backend under test (the external open-source app).
# Requires: Node 20+, git, Postgres + Redis running (docker compose up -d), and env vars:
#   STRIPE_SECRET_KEY, MEDUSA_ADMIN_EMAIL, MEDUSA_ADMIN_PASSWORD
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
APP="$HERE/app"

: "${STRIPE_SECRET_KEY:?set STRIPE_SECRET_KEY (sk_test_...)}"
: "${MEDUSA_ADMIN_EMAIL:?set MEDUSA_ADMIN_EMAIL}"
: "${MEDUSA_ADMIN_PASSWORD:?set MEDUSA_ADMIN_PASSWORD}"
case "$STRIPE_SECRET_KEY" in sk_test_*) ;; *) echo "Refusing: STRIPE_SECRET_KEY is not a test key"; exit 1;; esac

if [ ! -d "$APP" ]; then
  git clone --depth 1 https://github.com/medusajs/medusa-starter-default.git "$APP"
fi

cp "$HERE/medusa-config.ts" "$APP/medusa-config.ts"

cat > "$APP/.env" <<EOF
DATABASE_URL=postgres://medusa:medusa@localhost:5432/medusa
REDIS_URL=redis://localhost:6379
STORE_CORS=http://localhost:8000
ADMIN_CORS=http://localhost:9000
AUTH_CORS=http://localhost:8000,http://localhost:9000
JWT_SECRET=supersecret
COOKIE_SECRET=supersecret
STRIPE_API_KEY=$STRIPE_SECRET_KEY
STRIPE_WEBHOOK_SECRET=${STRIPE_WEBHOOK_SECRET:-whsec_local}
EOF

cd "$APP"
npm install
npx medusa db:migrate
npm run seed
npx medusa user -e "$MEDUSA_ADMIN_EMAIL" -p "$MEDUSA_ADMIN_PASSWORD" || echo "Admin user may already exist"

echo "Backend ready. Start it with: (cd medusa-env/app && npm run dev)"
