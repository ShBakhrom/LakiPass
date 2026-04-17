import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export type LivenessStatus = {
  status: "ok";
  uptimeSeconds: number;
  timestamp: string;
  service: "lakipass-backend";
  environment: string;
};

export type ReadinessStatus = {
  status: "ok" | "degraded";
  checks: {
    database: "up" | "down";
  };
  timestamp: string;
};

@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  liveness(): LivenessStatus {
    return {
      status: "ok",
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      service: "lakipass-backend",
      environment: process.env.NODE_ENV ?? "development"
    };
  }

  async readiness(): Promise<ReadinessStatus> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return {
        status: "ok",
        checks: {
          database: "up"
        },
        timestamp: new Date().toISOString()
      };
    } catch {
      return {
        status: "degraded",
        checks: {
          database: "down"
        },
        timestamp: new Date().toISOString()
      };
    }
  }
}
