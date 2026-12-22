#!/usr/bin/env bash
# Entrypoint of the `medusa` service in docker-compose.yml (profile "app").
# Runs the Medusa backend in a Linux container, for machines where native Node modules cannot
# load on the host (for example Windows with Smart App Control on, which blocks the
# unsigned @swc/core binary). medusa-env/app is mounted at /app; node_modules lives in a
# Docker volume so the Linux binaries never mix with the host's.
# Needs medusa-env/app and its .env, which `setup-backend.sh --prepare-only` creates.
set -euo pipefail
cd /app

if [ ! -f node_modules/.installed ]; then
  npm install
  touch node_modules/.installed
fi

npx medusa db:migrate

# Seed only an empty database: the starter's seed script fails if its regions already exist.
REGIONS="$(node -e "
  const { Client } = require('pg');
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  c.connect()
    .then(() => c.query('select count(*)::int as n from region'))
    .then((r) => { console.log(r.rows[0].n); return c.end(); })
    .catch((e) => { console.error(e.message); process.exit(1); });
")"
if [ "$REGIONS" = "0" ]; then
  npm run seed
fi

npx medusa user -e "$MEDUSA_ADMIN_EMAIL" -p "$MEDUSA_ADMIN_PASSWORD" || echo "Admin user may already exist"

exec npm run dev
