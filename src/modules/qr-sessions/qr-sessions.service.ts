import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { QrSessionStatus } from "@prisma/client";
import { createHash, randomUUID } from "crypto";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class QrSessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService
  ) {}

  async generate(userId: string, playgroundId: string) {
    const ttlSeconds = Number(this.configService.get("QR_TTL_SECONDS") ?? 45);
    const nonce = randomUUID();
    const nonceHash = createHash("sha256").update(nonce).digest("hex");
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

    const session = await this.prisma.qrSession.create({
      data: {
        userId,
        playgroundId,
        nonceHash,
        expiresAt,
        status: QrSessionStatus.ACTIVE
      }
    });

    return {
      qrPayload: `${session.id}.${nonce}`,
      expiresAt: session.expiresAt
    };
  }
}
