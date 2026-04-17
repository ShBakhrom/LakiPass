import { INestApplication } from "@nestjs/common";
import { randomUUID } from "crypto";
import type { NextFunction, Request, Response } from "express";
import { AllExceptionsFilter } from "../filters/all-exceptions.filter";

export function registerHttpInfrastructure(app: INestApplication): void {
  const http = app.getHttpAdapter().getInstance();
  http.use((req: Request, res: Response, next: NextFunction) => {
    const raw = req.headers["x-request-id"];
    const id =
      typeof raw === "string" && raw.trim().length > 0
        ? raw.trim().slice(0, 128)
        : randomUUID();
    req.requestId = id;
    res.setHeader("X-Request-Id", id);
    next();
  });

  app.useGlobalFilters(new AllExceptionsFilter());
}
