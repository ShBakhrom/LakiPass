# Integration Harness

Temporary client harness for end-to-end backend checks before native apps.

## Includes

- `postman/LakiPass-Integration.postman_collection.json`
- `postman/LakiPass-Local.postman_environment.json`
- `web/index.html`
- `web/app.js`

## Postman quick start

1. Import both Postman files from `integration-harness/postman/`.
2. Select the `LakiPass Local` environment.
3. Run requests in this order:
   - `Auth / Customer login`
   - If login fails: `Auth / Request password reset OTP` -> `Auth / Verify password reset OTP` -> `Auth / Reset password`
   - `Playgrounds / List playgrounds` (auto-sets `playgroundId`)
   - `Wallet / Purchase package` (supports `Idempotency-Key`)
   - `QR + Entry / Generate QR (customer)`
   - `QR + Entry / Validate entry (operator)`

Collection scripts auto-store tokens and key IDs from responses.

## Web quick start

1. Start API:

```bash
npm run start:dev
```

2. Serve harness page:

```bash
cd integration-harness/web
python3 -m http.server 5173
```

3. Open [http://localhost:5173](http://localhost:5173)
4. Use buttons top to bottom: customer login, operator login, list playgrounds, purchase, generate QR, validate entry.
5. If password is invalid, use the **Password reset (dev OTP)** section:
   - request OTP
   - verify OTP
   - reset password
   - login again with the new password

## Notes

- Uses seeded users by default (`Passw0rd!`).
- API base URL defaults to `http://localhost:4000/api`.
- `Idempotency-Key` defaults to a generated unique value if empty.
- Reset OTP code is auto-filled from `mockOtpCode` in local/dev mode.
