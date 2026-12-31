#!/usr/bin/env bash
# Disposable Postgres integration for file-only billing migrations 057–060
# and concurrent webhook races. Never production / Railway / live Stripe.
set -euo pipefail

if [[ "${STRIPE_LIVE_ENABLED:-}" == "true" ]]; then
  echo "Refusing: STRIPE_LIVE_ENABLED=true" >&2
  exit 1
fi

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "Refusing: DATABASE_URL is required" >&2
  exit 1
fi

case "${DATABASE_URL}" in
  *railway*|*rlwy.net*|*neon.tech*|*supabase.co*|*amazonaws.com*|*render.com*)
    echo "Refusing: DATABASE_URL is not a disposable local/CI host" >&2
    exit 1
    ;;
esac

export BILLING_PG_INTEGRATION=1
export NODE_ENV=test

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

echo "Billing Postgres integration: applying 057–060 + concurrent races (synthetic only)"
pnpm --filter @kosedge/web run test:billing-pg
