import { Body, Controller, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@prisma/client";
import { Roles } from "../../common/decorators/roles.decorator";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { JwtUser } from "../auth/types/jwt-user.type";
import { GenerateQrDto } from "./dto/generate-qr.dto";
import { QrSessionsService } from "./qr-sessions.service";

@ApiTags("qr-sessions")
@ApiBearerAuth("access-token")
@Controller("qr-sessions")
export class QrSessionsController {
  constructor(private readonly qrSessionsService: QrSessionsService) {}

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @Post("generate")
  @ApiOperation({ summary: "Create a one-time QR payload for a playground visit" })
  generate(@Req() req: { user: JwtUser }, @Body() body: GenerateQrDto) {
    return this.qrSessionsService.generate(req.user.sub, body.playgroundId);
  }
}
