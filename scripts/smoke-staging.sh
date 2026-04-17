#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${STAGING_BASE_URL:-http://localhost:4000/api}"
CUSTOMER_PHONE="${SMOKE_CUSTOMER_PHONE:-+998901111111}"
CUSTOMER_PASSWORD="${SMOKE_CUSTOMER_PASSWORD:-Passw0rd!}"
TIMEOUT_SECONDS="${SMOKE_TIMEOUT_SECONDS:-15}"

echo "Running staging smoke checks against: ${BASE_URL}"

health="$(curl -sS --max-time "${TIMEOUT_SECONDS}" "${BASE_URL}/health")"
node -e '
const body = JSON.parse(process.argv[1]);
if (body.status !== "ok") {
  throw new Error("health check failed");
}
' "${health}"
echo "✓ Health endpoint"

live="$(curl -sS --max-time "${TIMEOUT_SECONDS}" "${BASE_URL}/health/live")"
node -e '
const body = JSON.parse(process.argv[1]);
if (body.status !== "ok") {
  throw new Error("liveness check failed");
}
if (typeof body.uptimeSeconds !== "number") {
  throw new Error("liveness response missing uptimeSeconds");
}
' "${live}"
echo "✓ Liveness endpoint"

ready="$(curl -sS --max-time "${TIMEOUT_SECONDS}" "${BASE_URL}/health/ready")"
node -e '
const body = JSON.parse(process.argv[1]);
if (body.status !== "ok" || body?.checks?.database !== "up") {
  throw new Error("readiness check failed");
}
' "${ready}"
echo "✓ Readiness endpoint"

login="$(curl -sS --max-time "${TIMEOUT_SECONDS}" \
  -H "Content-Type: application/json" \
  -d "{\"phone\":\"${CUSTOMER_PHONE}\",\"password\":\"${CUSTOMER_PASSWORD}\"}" \
  "${BASE_URL}/auth/login")"

access_token="$(node -e '
const body = JSON.parse(process.argv[1]);
if (!body.accessToken) {
  throw new Error("login failed: no accessToken in response");
}
process.stdout.write(body.accessToken);
' "${login}")"
echo "✓ Customer login"

playgrounds="$(curl -sS --max-time "${TIMEOUT_SECONDS}" \
  -H "Authorization: Bearer ${access_token}" \
  "${BASE_URL}/playgrounds?page=1&limit=5")"

node -e '
const body = JSON.parse(process.argv[1]);
if (!Array.isArray(body.items)) {
  throw new Error("playgrounds listing failed");
}
' "${playgrounds}"
echo "✓ Authenticated playground listing"

echo "Staging smoke checks passed."
