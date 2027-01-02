#!/usr/bin/env bash
# Production smoke — Vercel (www) + Railway (model-service) must both answer.
# used_in_spread / KEI are not flipped here; this only proves the subscription
# surfaces are reachable after a deploy-vercel ship.
#
# Desk OS item D: CFB projections N=10000 is NOT asserted here (soak only).
# See scripts/ci/cfb-projections-n10000-soak.sh and
# .github/workflows/cfb-projections-soak.yml — not merge-blocking.
#
# C10 containment: while Railway api/worker/beat are deliberately OFFLINE,
# RAILWAY_EXPECTED_OFFLINE=true (default) treats HTTP 404 + body
# "Application not found" as a labeled CONTAINED pass. Any other status or
# body still fails. After Railway is restored, set the repo variable
# RAILWAY_EXPECTED_OFFLINE=false (or pass it as a workflow_dispatch input)
# to restore the strict /health + engine-status contract.
set -euo pipefail

WEB_BASE="${WEB_BASE:-https://www.kosedge.com}"
MODEL_BASE="${MODEL_BASE:-https://model-service-production-e253.up.railway.app}"
ATTEMPTS="${ATTEMPTS:-12}"
SLEEP_SECS="${SLEEP_SECS:-20}"
# Default true while C10 holds. Explicit false restores strict Railway checks.
RAILWAY_EXPECTED_OFFLINE="${RAILWAY_EXPECTED_OFFLINE:-true}"

pass=0
fail=0
contained=0

railway_offline_expected() {
  case "${RAILWAY_EXPECTED_OFFLINE:-true}" in
    1|true|TRUE|yes|YES|on|ON) return 0 ;;
    *) return 1 ;;
  esac
}

# True only for Railway platform 404 "Application not found" (service gone).
# 404 with any other body, 401/503/200, or curl 000 still fail.
railway_contained_404() {
  local code="$1"
  local body_file="$2"
  [[ "$code" == "404" ]] || return 1
  grep -qi -- "Application not found" "$body_file"
}

check() {
  local name="$1"
  local url="$2"
  local needle="${3:-}"
  local code
  code="$(curl -sS -o /tmp/kosedge-smoke-body.txt -w "%{http_code}" --max-time 30 "$url" || echo "000")"
  if [[ "$code" != "200" ]]; then
    echo "FAIL  $name  HTTP $code  $url"
    fail=$((fail + 1))
    return
  fi
  if [[ -n "$needle" ]] && ! grep -qi -- "$needle" /tmp/kosedge-smoke-body.txt; then
    echo "FAIL  $name  HTTP 200 but missing '${needle}'  $url"
    fail=$((fail + 1))
    return
  fi
  echo "PASS  $name  HTTP $code"
  pass=$((pass + 1))
}

# Parked CFB Power + Teams (#561 Coming soon) does not paint the 136-row
# census. That is not a page bug: CFB_EDGE_BOARD_PUBLIC_ENABLED stays false.
# Accept the parked heading OR the live census so reopen does not silently
# always-pass an empty shell.
check_cfb_teams() {
  local url="${WEB_BASE}/pro/cfb/teams"
  local code
  code="$(curl -sS -o /tmp/kosedge-smoke-body.txt -w "%{http_code}" --max-time 30 "$url" || echo "000")"
  if [[ "$code" != "200" ]]; then
    echo "FAIL  cfb teams  HTTP $code  $url"
    fail=$((fail + 1))
    return
  fi
  if grep -qi -- "Coming soon" /tmp/kosedge-smoke-body.txt; then
    echo "PASS  cfb teams  HTTP 200 (Coming soon — public numbers parked)"
    pass=$((pass + 1))
    return
  fi
  if grep -qi -- "136" /tmp/kosedge-smoke-body.txt; then
    echo "PASS  cfb teams  HTTP 200 (live 136 FBS census)"
    pass=$((pass + 1))
    return
  fi
  echo "FAIL  cfb teams  HTTP 200 but missing parked 'Coming soon' and live '136'  $url"
  fail=$((fail + 1))
}

check_railway_health() {
  local url="${MODEL_BASE}/health"
  local code
  code="$(curl -sS -o /tmp/kosedge-smoke-body.txt -w "%{http_code}" --max-time 30 "$url" || echo "000")"
  if railway_offline_expected && railway_contained_404 "$code" /tmp/kosedge-smoke-body.txt; then
    echo "CONTAINED  railway health  HTTP 404 Application not found (C10 Railway offline)  $url"
    contained=$((contained + 1))
    pass=$((pass + 1))
    return
  fi
  if railway_offline_expected; then
    echo "FAIL  railway health  expected CONTAINED 404 Application not found, got HTTP $code  $url"
    fail=$((fail + 1))
    return
  fi
  if [[ "$code" != "200" ]]; then
    echo "FAIL  railway health  HTTP $code  $url"
    fail=$((fail + 1))
    return
  fi
  if ! grep -qi -- "ok" /tmp/kosedge-smoke-body.txt; then
    echo "FAIL  railway health  HTTP 200 but missing 'ok'  $url"
    fail=$((fail + 1))
    return
  fi
  echo "PASS  railway health  HTTP $code"
  pass=$((pass + 1))
}

check_cfb_engine_status() {
  local engine_url="${MODEL_BASE}/cfb/season-engine/status?season=2026&as_of_week=1&demo=true"
  local code
  if [[ -n "${INTERNAL_API_SECRET:-}" ]]; then
    code="$(curl -sS -o /tmp/kosedge-smoke-body.txt -w "%{http_code}" --max-time 30 \
      -H "x-kosedge-secret: ${INTERNAL_API_SECRET}" "$engine_url" || echo "000")"
  else
    code="$(curl -sS -o /tmp/kosedge-smoke-body.txt -w "%{http_code}" --max-time 30 \
      "$engine_url" || echo "000")"
  fi

  if railway_offline_expected && railway_contained_404 "$code" /tmp/kosedge-smoke-body.txt; then
    echo "CONTAINED  cfb engine status  HTTP 404 Application not found (C10 Railway offline)"
    contained=$((contained + 1))
    pass=$((pass + 1))
    return
  fi
  if railway_offline_expected; then
    echo "FAIL  cfb engine status  expected CONTAINED 404 Application not found, got HTTP $code"
    fail=$((fail + 1))
    return
  fi

  # C10: /health is the public allowlist. Engine status is default-deny.
  if [[ -n "${INTERNAL_API_SECRET:-}" ]]; then
    if [[ "$code" != "200" ]] || ! grep -qi -- "engine_version" /tmp/kosedge-smoke-body.txt; then
      echo "FAIL  cfb engine status  HTTP $code  $engine_url"
      fail=$((fail + 1))
    else
      echo "PASS  cfb engine status  HTTP $code"
      pass=$((pass + 1))
    fi
  else
    if [[ "$code" == "401" || "$code" == "503" ]]; then
      echo "PASS  cfb engine status (C10 fail-closed, no INTERNAL_API_SECRET)  HTTP $code"
      pass=$((pass + 1))
    else
      echo "FAIL  cfb engine status expected 401/503 without secret, got HTTP $code"
      fail=$((fail + 1))
    fi
  fi
}

echo "Smoking ${WEB_BASE} + ${MODEL_BASE} (up to ${ATTEMPTS} attempts)..."
if railway_offline_expected; then
  echo "C10 containment ON (RAILWAY_EXPECTED_OFFLINE=${RAILWAY_EXPECTED_OFFLINE}): Railway 404 Application not found is CONTAINED."
else
  echo "C10 containment OFF (RAILWAY_EXPECTED_OFFLINE=${RAILWAY_EXPECTED_OFFLINE}): strict Railway /health + engine status."
fi

for i in $(seq 1 "$ATTEMPTS"); do
  pass=0
  fail=0
  contained=0
  echo "--- attempt ${i}/${ATTEMPTS} ---"
  check "web ping" "${WEB_BASE}/api/ping"
  check "cfb overview" "${WEB_BASE}/pro/cfb/overview" "Start here"
  check "cfb slate" "${WEB_BASE}/pro/cfb/slate" "Official slate"
  check "cfb model" "${WEB_BASE}/pro/cfb/model" "used_in_spread"
  check "cfb project-game" "${WEB_BASE}/pro/cfb/project-game" "Project Game"
  # Reachability only — N=10000 grain is soak/slow (cfb-projections-soak.yml), not merge-blocking.
  check "cfb projections" "${WEB_BASE}/pro/cfb/projections"
  check_cfb_teams
  check "cfb previews" "${WEB_BASE}/pro/cfb/previews" "team previews"
  check "cfb conferences" "${WEB_BASE}/pro/cfb/conferences" "conference previews"
  check "edge-board cfb" "${WEB_BASE}/edge-board/cfb" "Edge Board"
  check_railway_health
  check_cfb_engine_status

  if [[ "$fail" -eq 0 ]]; then
    echo "All ${pass} checks passed (${contained} CONTAINED)."
    exit 0
  fi
  if [[ "$i" -lt "$ATTEMPTS" ]]; then
    echo "Waiting ${SLEEP_SECS}s for Vercel/Railway to catch up..."
    sleep "$SLEEP_SECS"
  fi
done

echo "Production smoke failed: ${fail} check(s) still red after ${ATTEMPTS} attempts."
exit 1
