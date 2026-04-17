import type { CorsOptions } from "@nestjs/common/interfaces/external/cors-options.interface";

function parseAllowedOrigins(raw: string | undefined): string[] {
  if (!raw) {
    return [];
  }
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function envFlag(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) {
    return fallback;
  }
  return value.toLowerCase() === "true";
}

export function createCorsOptions(env: NodeJS.ProcessEnv = process.env): CorsOptions {
  const isProduction = env.NODE_ENV === "production";
  const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGINS);
  const allowNoOrigin = envFlag(env.CORS_ALLOW_NO_ORIGIN, true);

  return {
    credentials: true,
    origin(origin, callback) {
      // Non-browser clients (mobile native, curl, server-to-server) often send no Origin.
      if (!origin) {
        callback(null, allowNoOrigin);
        return;
      }

      if (allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      // In non-production, allow all origins if list is intentionally unset.
      if (!isProduction && allowedOrigins.length === 0) {
        callback(null, true);
        return;
      }

      callback(new Error("Origin not allowed by CORS"), false);
    }
  };
}
