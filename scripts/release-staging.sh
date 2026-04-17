#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${STAGING_BASE_URL:-http://localhost:4000/api}"
START_APP="${RELEASE_START_APP:-auto}"
WAIT_TIMEOUT_SECONDS="${RELEASE_WAIT_TIMEOUT_SECONDS:-45}"
PID_FILE=".release-staging.pid"
LOG_FILE=".release-staging.log"

release_started_app="false"

cleanup() {
  if [[ "${release_started_app}" == "true" ]] && [[ -f "${PID_FILE}" ]]; then
    read -r pid < "${PID_FILE}"
    if kill -0 "${pid}" >/dev/null 2>&1; then
      kill "${pid}" >/dev/null 2>&1 || true
      wait "${pid}" 2>/dev/null || true
    fi
    rm -f "${PID_FILE}"
  fi
}
trap cleanup EXIT

echo "==> Release checklist start"
echo "Target base URL: ${BASE_URL}"

echo "==> Building app"
npm run build

echo "==> Applying Prisma migrations"
npm run prisma:migrate:deploy

if [[ "${START_APP}" == "false" ]]; then
  echo "==> Skipping app start (RELEASE_START_APP=false)"
else
  should_start="false"
  if [[ "${START_APP}" == "true" ]]; then
    should_start="true"
  else
    if curl -fsS --max-time 3 "${BASE_URL}/health/live" >/dev/null 2>&1; then
      echo "==> Existing app detected, reusing it"
    else
      should_start="true"
    fi
  fi

  if [[ "${should_start}" == "true" ]]; then
    echo "==> Starting app for release checks"
    npm run staging:start >"${LOG_FILE}" 2>&1 &
    app_pid="$!"
    echo "${app_pid}" > "${PID_FILE}"
    release_started_app="true"

    echo "==> Waiting for readiness"
    start_ts="$(date +%s)"
    while true; do
      if curl -fsS --max-time 3 "${BASE_URL}/health/ready" >/dev/null 2>&1; then
        echo "✓ App ready"
        break
      fi
      now_ts="$(date +%s)"
      elapsed="$((now_ts - start_ts))"
      if (( elapsed >= WAIT_TIMEOUT_SECONDS )); then
        echo "Readiness timed out after ${WAIT_TIMEOUT_SECONDS}s"
        if [[ -f "${LOG_FILE}" ]]; then
          echo "App log: ${LOG_FILE}"
        fi
        exit 1
      fi
      sleep 1
    done
  fi
fi

echo "==> Running smoke checks"
npm run smoke:staging

echo "✅ Release checklist passed"
