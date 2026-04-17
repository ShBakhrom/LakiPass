import {
  ArgumentsHost,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { Request, Response } from "express";

export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const isProd = process.env.NODE_ENV === "production";

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const res = exception.getResponse();
      const base =
        typeof res === "object" && res !== null
          ? { ...(res as Record<string, unknown>) }
          : { message: res };
      response.status(status).json({
        ...base,
        statusCode: status,
        path: request.url,
        requestId: request.requestId,
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      this.logger.warn(
        `Prisma ${exception.code}: ${exception.message}`,
        exception.stack
      );
      response.status(HttpStatus.BAD_REQUEST).json({
        statusCode: HttpStatus.BAD_REQUEST,
        error: "Database Error",
        message: isProd ? "Request could not be completed" : exception.message,
        path: request.url,
        requestId: request.requestId,
        timestamp: new Date().toISOString()
      });
      return;
    }

    const err = exception instanceof Error ? exception : undefined;
    if (err) {
      this.logger.error(err.message, err.stack);
    } else {
      this.logger.error("Unhandled exception", exception);
    }

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: "Internal Server Error",
      message: isProd
        ? "Internal server error"
        : err?.message ?? "Internal server error",
      path: request.url,
      requestId: request.requestId,
      timestamp: new Date().toISOString()
    });
  }
}
