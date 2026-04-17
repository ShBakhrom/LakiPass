import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { HealthService } from "./health.service";

@ApiTags("health")
@Controller("health")
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get("live")
  @ApiOperation({ summary: "Liveness probe (process uptime and service metadata)" })
  live() {
    return this.healthService.liveness();
  }

  @Get("ready")
  @ApiOperation({ summary: "Readiness probe (database connectivity)" })
  async ready() {
    const status = await this.healthService.readiness();
    if (status.status !== "ok") {
      throw new ServiceUnavailableException(status);
    }
    return status;
  }

  @Get()
  @ApiOperation({ summary: "Health summary (backward-compatible alias)" })
  async check() {
    const live = this.healthService.liveness();
    const ready = await this.healthService.readiness();
    return {
      status: live.status,
      uptimeSeconds: live.uptimeSeconds,
      checks: ready.checks,
      timestamp: live.timestamp
    };
  }
}
