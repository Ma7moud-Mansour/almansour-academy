#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
git pull --ff-only origin main
npm ci

if [[ -f .env.production ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env.production
  set +a
fi

npm test
npm run build

# Always keep a verified pre-deploy database snapshot before applying migrations.
bash scripts/backup-postgres.sh
npm run db:migrate
npm run db:check

if command -v pm2 >/dev/null 2>&1; then
  pm2 startOrReload ecosystem.config.cjs --update-env
  pm2 save

  health_url="http://127.0.0.1:${PORT:-3000}/api/health"
  for attempt in {1..15}; do
    if curl --fail --silent --show-error "$health_url" >/dev/null; then
      echo "Deployment health check passed: $health_url"
      exit 0
    fi
    sleep 2
  done
  echo "Deployment health check failed: $health_url" >&2
  exit 1
else
  echo "PM2 is not installed. Install it once with: npm install -g pm2"
  exit 1
fi
