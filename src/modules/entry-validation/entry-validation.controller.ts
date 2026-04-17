import { Body, Controller, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@prisma/client";
import { Roles } from "../../common/decorators/roles.decorator";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { JwtUser } from "../auth/types/jwt-user.type";
import { ValidateEntryDto } from "./dto/validate-entry.dto";
import { EntryValidationService } from "./entry-validation.service";

@ApiTags("entry")
@ApiBearerAuth("access-token")
@Controller("entry")
export class EntryValidationController {
  constructor(
    private readonly entryValidationService: EntryValidationService
  ) {}

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.OPERATOR_OWNER, UserRole.OPERATOR_STAFF, UserRole.ADMIN)
  @Post("validate")
  @ApiOperation({ summary: "Validate customer QR and deduct playground coin price" })
  validate(@Req() req: { user: JwtUser }, @Body() body: ValidateEntryDto) {
    return this.entryValidationService.validate(body.qrPayload, req.user.sub);
  }
}
