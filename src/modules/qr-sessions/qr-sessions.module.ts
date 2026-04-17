import { Module } from "@nestjs/common";
import { QrSessionsController } from "./qr-sessions.controller";
import { QrSessionsService } from "./qr-sessions.service";

@Module({
  controllers: [QrSessionsController],
  providers: [QrSessionsService],
  exports: [QrSessionsService]
})
export class QrSessionsModule {}
