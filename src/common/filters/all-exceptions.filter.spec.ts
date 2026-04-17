import {
  ArgumentsHost,
  BadRequestException,
  HttpStatus,
  Logger
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { Request, Response } from "express";
import { AllExceptionsFilter } from "./all-exceptions.filter";

describe("AllExceptionsFilter", () => {
  const filter = new AllExceptionsFilter();
  let prevEnv: string | undefined;

  beforeEach(() => {
    prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "development";
    jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    process.env.NODE_ENV = prevEnv;
    jest.restoreAllMocks();
  });

  function mockHost(req: Partial<Request>, res: Partial<Response>): ArgumentsHost {
    return {
      switchToHttp: () => ({
        getRequest: () => req as Request,
        getResponse: () => res as Response
      })
    } as ArgumentsHost;
  }

  it("adds path, requestId, and timestamp to HttpException JSON", () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const res = { status } as unknown as Response;
    const req = {
      url: "/api/x",
      requestId: "req-abc"
    } as Request;

    filter.catch(
      new BadRequestException("bad"),
      mockHost(req, res)
    );

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        path: "/api/x",
        requestId: "req-abc",
        timestamp: expect.any(String)
      })
    );
  });

  it("maps PrismaClientKnownRequestError to 400", () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const err = new Prisma.PrismaClientKnownRequestError("db", {
      code: "P2002",
      clientVersion: "t"
    });

    filter.catch(
      err,
      mockHost({ url: "/api/y", requestId: "r2" } as Request, { status } as unknown as Response)
    );

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.BAD_REQUEST,
        error: "Database Error",
        message: "db"
      })
    );
  });

  it("hides Prisma message in production", () => {
    process.env.NODE_ENV = "production";
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const err = new Prisma.PrismaClientKnownRequestError("secret", {
      code: "P2002",
      clientVersion: "t"
    });

    filter.catch(
      err,
      mockHost({ url: "/", requestId: "r" } as Request, { status } as unknown as Response)
    );

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "Request could not be completed"
      })
    );
  });

  it("returns 500 for unknown errors", () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });

    filter.catch(
      new Error("boom"),
      mockHost({ url: "/", requestId: "r" } as Request, { status } as unknown as Response)
    );

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        message: "boom"
      })
    );
  });
});
