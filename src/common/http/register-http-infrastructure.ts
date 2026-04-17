import { INestApplication } from "@nestjs/common";
import { randomUUID } from "crypto";
import type { NextFunction, Request, Response } from "express";
import { AllExceptionsFilter } from "../filters/all-exceptions.filter";

type RateRule = {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  limit: number;
  windowMs: number;
};

type Bucket = {
  count: number;
  resetAtMs: number;
};

const rateBuckets = new Map<string, Bucket>();

function isRateLimitEnabled(): boolean {
  if (process.env.NODE_ENV === "test") {
    return false;
  }
  return process.env.AUTH_RATE_LIMIT_ENABLED !== "false";
}

function isHttpRequestLoggingEnabled(): boolean {
  if (process.env.NODE_ENV === "test") {
    return false;
  }
  return process.env.HTTP_REQUEST_LOG_ENABLED !== "false";
}

function authRateRules(): RateRule[] {
  const loginLimit = Number(process.env.RATE_LIMIT_AUTH_LOGIN_PER_MIN ?? 10);
  const otpRequestLimit = Number(
    process.env.RATE_LIMIT_AUTH_OTP_REQUEST_PER_MIN ?? 5
  );
  const otpVerifyLimit = Number(
    process.env.RATE_LIMIT_AUTH_OTP_VERIFY_PER_MIN ?? 10
  );
  const resetLimit = Number(process.env.RATE_LIMIT_AUTH_RESET_PER_MIN ?? 10);
  const refreshLimit = Number(
    process.env.RATE_LIMIT_AUTH_REFRESH_PER_MIN ?? 30
  );
  const minuteMs = 60_000;

  return [
    { method: "POST", path: "/api/auth/login", limit: loginLimit, windowMs: minuteMs },
    {
      method: "POST",
      path: "/api/auth/signup/otp/request",
      limit: otpRequestLimit,
      windowMs: minuteMs
    },
    {
      method: "POST",
      path: "/api/auth/password/otp/request",
      limit: otpRequestLimit,
      windowMs: minuteMs
    },
    {
      method: "POST",
      path: "/api/auth/signup/otp/verify",
      limit: otpVerifyLimit,
      windowMs: minuteMs
    },
    {
      method: "POST",
      path: "/api/auth/password/otp/verify",
      limit: otpVerifyLimit,
      windowMs: minuteMs
    },
    {
      method: "POST",
      path: "/api/auth/password/reset",
      limit: resetLimit,
      windowMs: minuteMs
    },
    {
      method: "POST",
      path: "/api/auth/refresh",
      limit: refreshLimit,
      windowMs: minuteMs
    }
  ];
}

function cleanupOldBuckets(now: number): void {
  for (const [key, value] of rateBuckets.entries()) {
    if (value.resetAtMs <= now) {
      rateBuckets.delete(key);
    }
  }
}

function applyAuthRateLimits(req: Request, res: Response): boolean {
  if (!isRateLimitEnabled()) {
    return true;
  }

  const method = req.method.toUpperCase() as RateRule["method"];
  const path = req.path;
  const rule = authRateRules().find(
    (item) => item.method === method && item.path === path
  );
  if (!rule) {
    return true;
  }

  const now = Date.now();
  cleanupOldBuckets(now);

  const clientId =
    req.ip ||
    req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() ||
    "unknown";
  const bucketKey = `${rule.method}:${rule.path}:${clientId}`;
  const current = rateBuckets.get(bucketKey);

  if (!current || current.resetAtMs <= now) {
    rateBuckets.set(bucketKey, { count: 1, resetAtMs: now + rule.windowMs });
    return true;
  }

  if (current.count >= rule.limit) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((current.resetAtMs - now) / 1000)
    );
    res.setHeader("Retry-After", String(retryAfterSeconds));
    res.status(429).json({
      statusCode: 429,
      error: "Too Many Requests",
      message: "Too many authentication requests, please try again later",
      path: req.url,
      requestId: req.requestId,
      timestamp: new Date().toISOString()
    });
    return false;
  }

  current.count += 1;
  rateBuckets.set(bucketKey, current);
  return true;
}

export function registerHttpInfrastructure(app: INestApplication): void {
  const http = app.getHttpAdapter().getInstance();
  const shouldLogHttpRequests = isHttpRequestLoggingEnabled();
  http.use((req: Request, res: Response, next: NextFunction) => {
    const startedAt = process.hrtime.bigint();
    const raw = req.headers["x-request-id"];
    const id =
      typeof raw === "string" && raw.trim().length > 0
        ? raw.trim().slice(0, 128)
        : randomUUID();
    req.requestId = id;
    res.setHeader("X-Request-Id", id);

    if (!applyAuthRateLimits(req, res)) {
      return;
    }

    if (shouldLogHttpRequests) {
      res.on("finish", () => {
        const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
        const log = {
          level: "info",
          event: "http_request",
          requestId: req.requestId,
          method: req.method,
          path: req.path,
          statusCode: res.statusCode,
          durationMs: Math.round(elapsedMs * 100) / 100,
          ip: req.ip,
          userAgent: req.headers["user-agent"] ?? null
        };
        console.log(JSON.stringify(log));
      });
    }

    next();
  });

  app.useGlobalFilters(new AllExceptionsFilter());
}
