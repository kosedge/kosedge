#!/usr/bin/env bash
# CFB projections N=10000 soak — Desk OS item D.
#
# NOT merge-blocking. NOT part of Production Smoke / deploy-vercel ship bar.
# Soak only: scheduled + workflow_dispatch (.github/workflows/cfb-projections-soak.yml).
# N is unchanged (still asserts N=10000). Do not retune N here; ticket on failure.
#
# Why moved: intermittent CFB page grain was failing NFL Desk OS / deploy-vercel
# smoke while Railway + the rest of the CFB suite were healthy.
#
# Stale-grep fix (2026-12-31): Next.js RSC serializes <strong>N={n_sims}</strong>
# as ["N=",10000], so a literal "N=10000" substring is absent even when the
# grain is 10000. Match concatenated HTML or the RSC split. Grain stays 10000.
#
# Does not depend on Railway. Packaged Vercel artifact
# apps/web/lib/data/cfb-season-projections-2026.json (n_sims=10000).
# No C10 skip — a miss still means the published grain is gone or the
# page failed to render it.
set -euo pipefail

WEB_BASE="${WEB_BASE:-https://www.kosedge.com}"
ATTEMPTS="${ATTEMPTS:-8}"
SLEEP_SECS="${SLEEP_SECS:-20}"
# soak/slow marker — this script is the soak job entrypoint (not pytest.skip).
SOAK_MARKER="soak/slow"

pass=0
fail=0

# True when the page still documents N=10000, including RSC flight encoding.
# Next.js may emit concatenated HTML (N=10000), raw RSC (["N=",10000]), or
# the same RSC nested in a JS string (\"N=\",10000). Grain stays 10000.
has_n10000_grain() {
  local f="$1"
  grep -q -- "N=10000" "$f" && return 0
  grep -qE -- '"N=",[[:space:]]*10000' "$f" && return 0
  grep -Fq -- '\"N=\",10000' "$f" && return 0
  return 1
}

check() {
  local name="$1"
  local url="$2"
  local code
  code="$(curl -sS -o /tmp/kosedge-cfb-soak-body.txt -w "%{http_code}" --max-time 30 "$url" || echo "000")"
  if [[ "$code" != "200" ]]; then
    echo "FAIL  $name  HTTP $code  $url"
    fail=$((fail + 1))
    return
  fi
  if ! has_n10000_grain /tmp/kosedge-cfb-soak-body.txt; then
    echo "FAIL  $name  HTTP 200 but missing N=10000 grain (literal or RSC [\"N=\",10000])  $url"
    fail=$((fail + 1))
    return
  fi
  echo "PASS  $name  HTTP $code (N=10000 grain)"
  pass=$((pass + 1))
}

echo "CFB projections N=10000 soak (${SOAK_MARKER}) against ${WEB_BASE}"
echo "Not merge-blocking — see .github/workflows/cfb-projections-soak.yml"
echo "Railway-independent: packaged Vercel artifact; no C10 containment skip."

for i in $(seq 1 "$ATTEMPTS"); do
  pass=0
  fail=0
  echo "--- attempt ${i}/${ATTEMPTS} ---"
  check "cfb projections N=10000" "${WEB_BASE}/pro/cfb/projections"
  if [[ "$fail" -eq 0 ]]; then
    echo "Soak passed (${pass} checks)."
    exit 0
  fi
  if [[ "$i" -lt "$ATTEMPTS" ]]; then
    echo "Waiting ${SLEEP_SECS}s..."
    sleep "$SLEEP_SECS"
  fi
done

echo "CFB projections N=10000 soak failed after ${ATTEMPTS} attempts — open a ticket; do not fail Desk OS / deploy-vercel."
exit 1
