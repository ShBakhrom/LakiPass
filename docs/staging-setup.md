# Staging setup

This runbook prepares a dedicated staging environment for the backend.

## 1) Create staging DB

- Provision a PostgreSQL database only for staging.
- Create a least-privileged DB user for the app.
- Put the connection string into `DATABASE_URL`.

## 2) Configure staging env vars

1. Copy `.env.staging.example` to your staging secrets store.
2. Replace values for:
   - `DATABASE_URL`
   - `JWT_ACCESS_SECRET`
   - `JWT_REFRESH_SECRET`
3. Keep `NODE_ENV=staging`.
4. Keep `API_DOCS_ENABLED=false` unless you intentionally need docs.

## 3) Deploy flow

Run in order during each staging release:

```bash
npm ci
npm run staging:prepare
```

This performs:

- `npm run build`
- `npm run prisma:migrate:deploy`

Then start the app process with staging env loaded:

```bash
npm run staging:start
```

Or run the full release checklist in one command:

```bash
npm run release:staging
```

`release:staging` performs:

- build
- `prisma migrate deploy`
- app startup/readiness wait (if app is not already running)
- smoke checks

## 4) Smoke checks after deploy

Run:

```bash
npm run smoke:staging
```

Optional vars:

- `STAGING_BASE_URL` (default: `http://localhost:4000/api`)
- `SMOKE_CUSTOMER_PHONE` (default: `+998901111111`)
- `SMOKE_CUSTOMER_PASSWORD` (default: `Passw0rd!`)
- `SMOKE_TIMEOUT_SECONDS` (default: `15`)

Release checklist optional vars:

- `STAGING_BASE_URL` (default: `http://localhost:4000/api`)
- `RELEASE_START_APP` (`auto` | `true` | `false`, default: `auto`)
- `RELEASE_WAIT_TIMEOUT_SECONDS` (default: `45`)

This script checks:

- `GET /health`
- `GET /health/live`
- `GET /health/ready`
- customer login
- authenticated playground listing

## 5) Safety notes

- Never run `prisma migrate dev` in staging.
- Never reuse local/dev DB for staging.
- Rotate JWT secrets if exposed.
- Structured JSON request logs are emitted for each HTTP request.
- Auth route rate limiting is enabled by default in staging.
