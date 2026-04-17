import { INestApplication } from "@nestjs/common";
import { UserRole, UserStatus } from "@prisma/client";
import { config as loadEnv } from "dotenv";
import { hash } from "bcryptjs";
import request from "supertest";
import { join } from "path";

loadEnv({ path: join(process.cwd(), ".env") });
import { PrismaService } from "../src/modules/prisma/prisma.service";
import { createTestApp } from "./helpers/create-test-app";
import { resetDatabase } from "./helpers/reset-db";
import {
  E2E_CUSTOMER_PHONE,
  E2E_OPERATOR_PHONE,
  E2E_PASSWORD,
  seedE2eData
} from "./helpers/seed-e2e";

function ensureJwtEnv(): void {
  process.env.JWT_ACCESS_SECRET =
    process.env.JWT_ACCESS_SECRET ??
    "e2e-test-jwt-access-secret-key-min-length-32";
  process.env.JWT_REFRESH_SECRET =
    process.env.JWT_REFRESH_SECRET ??
    "e2e-test-jwt-refresh-secret-key-min-length-32";
}

function uniqSignupPhone(): string {
  const n = Math.floor(1000000 + Math.random() * 8999999);
  return `+99890${String(n)}`;
}

describe("App (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(() => {
    if (!process.env.DATABASE_URL) {
      throw new Error(
        "E2E tests require DATABASE_URL (e.g. point at a dedicated Postgres database for testing)."
      );
    }
    ensureJwtEnv();
  });

  beforeEach(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await resetDatabase(prisma);
    await seedE2eData(prisma);
  });

  afterEach(async () => {
    await app.close();
  });

  it("GET /api/health returns ok", async () => {
    const res = await request(app.getHttpServer()).get("/api/health").expect(200);
    expect(res.body).toMatchObject({
      status: "ok",
      checks: {
        database: "up"
      }
    });
  });

  it("GET /api/health/live and /api/health/ready are healthy", async () => {
    const live = await request(app.getHttpServer()).get("/api/health/live").expect(200);
    expect(live.body).toMatchObject({
      status: "ok",
      service: "lakipass-backend"
    });

    const ready = await request(app.getHttpServer())
      .get("/api/health/ready")
      .expect(200);
    expect(ready.body).toMatchObject({
      status: "ok",
      checks: {
        database: "up"
      }
    });
  });

  it("GET /api/playgrounds lists approved playgrounds for customer", async () => {
    const customerLogin = await request(app.getHttpServer())
      .post("/api/auth/login")
      .send({ phone: E2E_CUSTOMER_PHONE, password: E2E_PASSWORD })
      .expect(201);

    const res = await request(app.getHttpServer())
      .get("/api/playgrounds")
      .set("Authorization", `Bearer ${customerLogin.body.accessToken as string}`)
      .expect(200);
    expect(res.body.items).toBeDefined();
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.total).toBeGreaterThanOrEqual(1);
    expect(res.body.page).toBe(1);
    expect(res.body.limit).toBe(20);
    expect(res.body.items[0]).toMatchObject({
      name: "E2E Playground",
      isApproved: true
    });
  });

  it("GET /api/playgrounds denies operator staff", async () => {
    const operatorLogin = await request(app.getHttpServer())
      .post("/api/auth/login")
      .send({ phone: E2E_OPERATOR_PHONE, password: E2E_PASSWORD })
      .expect(201);

    await request(app.getHttpServer())
      .get("/api/playgrounds")
      .set("Authorization", `Bearer ${operatorLogin.body.accessToken as string}`)
      .expect(403);
  });

  it("GET /api/playgrounds/:id returns 404 when missing", async () => {
    const customerLogin = await request(app.getHttpServer())
      .post("/api/auth/login")
      .send({ phone: E2E_CUSTOMER_PHONE, password: E2E_PASSWORD })
      .expect(201);

    await request(app.getHttpServer())
      .get("/api/playgrounds/clz_nonexistent_playground")
      .set("Authorization", `Bearer ${customerLogin.body.accessToken as string}`)
      .expect(404);
  });

  it("signup → complete → /auth/me", async () => {
    const phone = uniqSignupPhone();
    const otpReq = await request(app.getHttpServer())
      .post("/api/auth/signup/otp/request")
      .send({ phone })
      .expect(201);

    const code = otpReq.body.mockOtpCode as string;
    expect(code).toMatch(/^\d{6}$/);

    await request(app.getHttpServer())
      .post("/api/auth/signup/otp/verify")
      .send({ phone, code })
      .expect(201);

    const complete = await request(app.getHttpServer())
      .post("/api/auth/signup/complete")
      .send({
        phone,
        password: E2E_PASSWORD,
        fullName: "New Signup User"
      })
      .expect(201);

    expect(complete.body.accessToken).toBeDefined();
    expect(complete.body.user.phone).toBe(phone);

    const me = await request(app.getHttpServer())
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${complete.body.accessToken as string}`)
      .expect(200);

    expect(me.body.phone).toBe(phone);
    expect(me.body.fullName).toBe("New Signup User");
  });

  it("login, refresh, logout invalidate refresh", async () => {
    const login = await request(app.getHttpServer())
      .post("/api/auth/login")
      .send({ phone: E2E_CUSTOMER_PHONE, password: E2E_PASSWORD })
      .expect(201);

    const { accessToken, refreshToken } = login.body as {
      accessToken: string;
      refreshToken: string;
    };

    const refreshed = await request(app.getHttpServer())
      .post("/api/auth/refresh")
      .send({ refreshToken })
      .expect(201);

    expect(refreshed.body.accessToken).toBeDefined();
    expect(refreshed.body.refreshToken).toBeDefined();

    await request(app.getHttpServer())
      .post("/api/auth/logout")
      .set("Authorization", `Bearer ${refreshed.body.accessToken as string}`)
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/auth/refresh")
      .send({ refreshToken: refreshed.body.refreshToken as string })
      .expect(401);
  });

  it("password reset flow then login with new password", async () => {
    const phone = uniqSignupPhone();
    await prisma.user.create({
      data: {
        phone,
        email: `pw-reset-${Date.now()}@test.local`,
        fullName: "PW Reset User",
        isProfileCompleted: true,
        passwordHash: await hash(E2E_PASSWORD, 10),
        role: UserRole.CUSTOMER,
        status: UserStatus.ACTIVE,
        wallet: { create: { balance: 0 } }
      }
    });

    const otpReq = await request(app.getHttpServer())
      .post("/api/auth/password/otp/request")
      .send({ phone })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/auth/password/otp/verify")
      .send({ phone, code: otpReq.body.mockOtpCode as string })
      .expect(201);

    const newPassword = "NewPassw0rd!ZZ";
    await request(app.getHttpServer())
      .post("/api/auth/password/reset")
      .send({ phone, newPassword })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/auth/login")
      .send({ phone, password: E2E_PASSWORD })
      .expect(401);

    const loggedIn = await request(app.getHttpServer())
      .post("/api/auth/login")
      .send({ phone, password: newPassword })
      .expect(201);

    expect(loggedIn.body.user.phone).toBe(phone);
  });

  it("wallet purchase credits balance", async () => {
    const login = await request(app.getHttpServer())
      .post("/api/auth/login")
      .send({ phone: E2E_CUSTOMER_PHONE, password: E2E_PASSWORD })
      .expect(201);

    const token = login.body.accessToken as string;
    const pkg = await prisma.coinPackage.findFirstOrThrow();

    const before = await request(app.getHttpServer())
      .get("/api/wallet/me")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    const purchase = await request(app.getHttpServer())
      .post("/api/wallet/purchase")
      .set("Authorization", `Bearer ${token}`)
      .send({ packageId: pkg.id })
      .expect(201);

    expect(purchase.body.balance).toBe(before.body.balance + pkg.coinAmount);

    const after = await request(app.getHttpServer())
      .get("/api/wallet/me")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    expect(after.body.balance).toBe(purchase.body.balance);
  });

  it("wallet purchase is idempotent with Idempotency-Key", async () => {
    const login = await request(app.getHttpServer())
      .post("/api/auth/login")
      .send({ phone: E2E_CUSTOMER_PHONE, password: E2E_PASSWORD })
      .expect(201);

    const token = login.body.accessToken as string;
    const pkg = await prisma.coinPackage.findFirstOrThrow();
    const idemKey = `idem-e2e-${Date.now()}-${Math.random()}`;

    const first = await request(app.getHttpServer())
      .post("/api/wallet/purchase")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", idemKey)
      .send({ packageId: pkg.id })
      .expect(201);

    expect(first.body.idempotentReplay).toBeUndefined();

    const second = await request(app.getHttpServer())
      .post("/api/wallet/purchase")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", idemKey)
      .send({ packageId: pkg.id })
      .expect(201);

    expect(second.body.purchaseId).toBe(first.body.purchaseId);
    expect(second.body.idempotentReplay).toBe(true);
    expect(second.body.balance).toBe(first.body.balance);
  });

  it("QR generate then entry validate deducts coins", async () => {
    const playground = await prisma.playground.findFirstOrThrow();
    const playgroundId = playground.id;

    const customerLogin = await request(app.getHttpServer())
      .post("/api/auth/login")
      .send({ phone: E2E_CUSTOMER_PHONE, password: E2E_PASSWORD })
      .expect(201);

    const customerToken = customerLogin.body.accessToken as string;

    const qrRes = await request(app.getHttpServer())
      .post("/api/qr-sessions/generate")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ playgroundId })
      .expect(201);

    const qrPayload = qrRes.body.qrPayload as string;
    expect(qrPayload).toContain(".");

    const beforeWallet = await prisma.wallet.findUnique({
      where: { userId: (await prisma.user.findUniqueOrThrow({ where: { phone: E2E_CUSTOMER_PHONE } })).id }
    });

    const operatorLogin = await request(app.getHttpServer())
      .post("/api/auth/login")
      .send({ phone: E2E_OPERATOR_PHONE, password: E2E_PASSWORD })
      .expect(201);

    const entry = await request(app.getHttpServer())
      .post("/api/entry/validate")
      .set("Authorization", `Bearer ${operatorLogin.body.accessToken as string}`)
      .send({ qrPayload })
      .expect(201);

    expect(entry.body).toMatchObject({
      result: "SUCCESS",
      deductedCoins: playground.coinPrice
    });

    const afterWallet = await prisma.wallet.findUnique({
      where: { userId: beforeWallet!.userId }
    });

    expect(afterWallet!.balance).toBe(beforeWallet!.balance - playground.coinPrice);
  });

  it("operator cannot purchase coins", async () => {
    const login = await request(app.getHttpServer())
      .post("/api/auth/login")
      .send({ phone: E2E_OPERATOR_PHONE, password: E2E_PASSWORD })
      .expect(201);

    const pkg = await prisma.coinPackage.findFirstOrThrow();

    await request(app.getHttpServer())
      .post("/api/wallet/purchase")
      .set("Authorization", `Bearer ${login.body.accessToken as string}`)
      .send({ packageId: pkg.id })
      .expect(403);
  });
});
