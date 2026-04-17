# LakiPass Backend

Initial backend scaffold for LakiPass using:
- NestJS
- Prisma
- PostgreSQL

## 1) Prerequisites
- Node.js 20+
- npm
- PostgreSQL running locally

## 2) Setup
```bash
cd backend
cp .env.example .env
npm install
```

Update `DATABASE_URL` in `.env` if your local Postgres credentials are different.

## 3) Create Database Schema
```bash
npx prisma generate
npx prisma migrate dev --name init
npx prisma db seed
```

## 4) Run API
```bash
npm run start:dev
```

Health endpoint:
- `GET /api/health`

## 5) Starter API Endpoints
- `POST /api/auth/signup/otp/request`
- `POST /api/auth/signup/otp/verify`
- `POST /api/auth/signup/complete`
- `POST /api/auth/login` (phone + password)
- `POST /api/auth/password/otp/request`
- `POST /api/auth/password/otp/verify`
- `POST /api/auth/password/reset`
- `POST /api/auth/refresh`
- `POST /api/auth/profile` (Bearer token)
- `GET /api/auth/me` (Bearer token)
- `GET /api/playgrounds`
- `GET /api/playgrounds/:id`
- `GET /api/wallet/me` (Bearer token, customer/admin)
- `POST /api/wallet/purchase` (Bearer token, customer)
- `POST /api/qr-sessions/generate` (Bearer token, customer)
- `POST /api/entry/validate` (Bearer token, operator/admin)

## 6) Seeded Demo Accounts
After running seed:
- customer: `+998901111111`
- operator: `+998902222222`
- admin: `+998903333333`

Signup OTP request example:
```bash
curl -X POST http://localhost:4000/api/auth/signup/otp/request \
  -H "Content-Type: application/json" \
  -d '{"phone":"+998901111111"}'
```

Signup OTP verify example (use `mockOtpCode` returned by request endpoint):
```bash
curl -X POST http://localhost:4000/api/auth/signup/otp/verify \
  -H "Content-Type: application/json" \
  -d '{"phone":"+998901111111","code":"123456"}'
```

Signup complete example (password is set here):
```bash
curl -X POST http://localhost:4000/api/auth/signup/complete \
  -H "Content-Type: application/json" \
  -d '{"phone":"+998901111111","password":"Passw0rd!","fullName":"Demo User"}'
```

Login example (no OTP for login):
```bash
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"phone":"+998901111111","password":"Passw0rd!"}'
```

## Notes
- OTP is used only for signup and forgot password.
- Dev OTP policy: 2 minute expiry, max 5 attempts, resend cooldown 30 seconds.
- QR payload is one-time and short-lived.
- Each successful scan consumes that QR; customer must generate a new QR for next child.
- Coin deduction is done atomically with validation transaction.

## 7) Integration Harness (Postman + temporary web client)

Use `integration-harness/` to run end-to-end API flows quickly while mobile clients are not ready.

- Postman assets:
  - `integration-harness/postman/LakiPass-Integration.postman_collection.json`
  - `integration-harness/postman/LakiPass-Local.postman_environment.json`
- Web harness:
  - `integration-harness/web/index.html`
  - `integration-harness/web/app.js`

Web harness run:

```bash
cd integration-harness/web
python3 -m http.server 5173
```

Then open [http://localhost:5173](http://localhost:5173) while API is running.
