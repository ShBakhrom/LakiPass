import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  Req,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@prisma/client";
import { Roles } from "../../common/decorators/roles.decorator";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { JwtUser } from "../auth/types/jwt-user.type";
import { PurchaseCoinsDto } from "./dto/purchase-coins.dto";
import { WalletService } from "./wallet.service";

@ApiTags("wallet")
@ApiBearerAuth("access-token")
@Controller("wallet")
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER, UserRole.ADMIN)
  @Get("me")
  @ApiOperation({ summary: "Current user's wallet and recent ledger entries" })
  getWallet(@Req() req: { user: JwtUser }) {
    return this.walletService.getWallet(req.user.sub);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @Post("purchase")
  @ApiOperation({
    summary: "Purchase a coin package (idempotent when Idempotency-Key is sent)"
  })
  @ApiHeader({
    name: "Idempotency-Key",
    required: false,
    description:
      "Optional unique key per purchase attempt; replays return the same purchase without double-crediting."
  })
  purchase(
    @Req() req: { user: JwtUser },
    @Body() body: PurchaseCoinsDto,
    @Headers("idempotency-key") idempotencyKey?: string
  ) {
    return this.walletService.purchasePackage(
      req.user.sub,
      body.packageId,
      idempotencyKey
    );
  }
}
