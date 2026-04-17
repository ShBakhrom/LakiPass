import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { RolesGuard } from "./common/guards/roles.guard";
import { AuthModule } from "./modules/auth/auth.module";
import { EntryValidationModule } from "./modules/entry-validation/entry-validation.module";
import { HealthModule } from "./modules/health/health.module";
import { PlaygroundsModule } from "./modules/playgrounds/playgrounds.module";
import { PrismaModule } from "./modules/prisma/prisma.module";
import { QrSessionsModule } from "./modules/qr-sessions/qr-sessions.module";
import { WalletModule } from "./modules/wallet/wallet.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    HealthModule,
    PlaygroundsModule,
    WalletModule,
    QrSessionsModule,
    EntryValidationModule
  ],
  providers: [RolesGuard]
})
export class AppModule {}
