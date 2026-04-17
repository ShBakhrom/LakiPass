import { createCorsOptions } from "./cors-options";

describe("createCorsOptions", () => {
  function evaluateOrigin(
    env: NodeJS.ProcessEnv,
    origin: string | undefined
  ): Promise<{ err: Error | null; allow: boolean | undefined }> {
    const options = createCorsOptions(env);
    const originHandler = options.origin;
    if (typeof originHandler !== "function") {
      throw new Error("origin handler is expected to be a function");
    }

    return new Promise((resolve) => {
      originHandler(origin as any, (err, allowedOrigin) => {
        resolve({
          err,
          allow: typeof allowedOrigin === "boolean" ? allowedOrigin : undefined
        });
      });
    });
  }

  it("allows listed origin in production", async () => {
    const result = await evaluateOrigin(
      {
        NODE_ENV: "production",
        ALLOWED_ORIGINS: "https://app.example.com,https://admin.example.com"
      },
      "https://app.example.com"
    );
    expect(result.err).toBeNull();
    expect(result.allow).toBe(true);
  });

  it("blocks non-listed origin in production", async () => {
    const result = await evaluateOrigin(
      {
        NODE_ENV: "production",
        ALLOWED_ORIGINS: "https://app.example.com"
      },
      "https://evil.example.com"
    );
    expect(result.err).toBeInstanceOf(Error);
    expect(result.allow).toBe(false);
  });

  it("allows no-origin clients by default", async () => {
    const result = await evaluateOrigin(
      {
        NODE_ENV: "production",
        ALLOWED_ORIGINS: "https://app.example.com"
      },
      undefined
    );
    expect(result.err).toBeNull();
    expect(result.allow).toBe(true);
  });

  it("can disallow no-origin clients via env", async () => {
    const result = await evaluateOrigin(
      {
        NODE_ENV: "production",
        CORS_ALLOW_NO_ORIGIN: "false"
      },
      undefined
    );
    expect(result.err).toBeNull();
    expect(result.allow).toBe(false);
  });

  it("allows any origin in non-production when allowlist is empty", async () => {
    const result = await evaluateOrigin(
      {
        NODE_ENV: "development"
      },
      "https://random-origin-for-local-test.com"
    );
    expect(result.err).toBeNull();
    expect(result.allow).toBe(true);
  });
});
