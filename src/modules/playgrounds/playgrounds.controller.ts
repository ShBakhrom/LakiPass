import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@prisma/client";
import { Roles } from "../../common/decorators/roles.decorator";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { ListPlaygroundsQueryDto } from "./dto/list-playgrounds-query.dto";
import { PlaygroundsService } from "./playgrounds.service";

@ApiTags("playgrounds")
@Controller("playgrounds")
export class PlaygroundsController {
  constructor(private readonly playgroundsService: PlaygroundsService) {}

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER, UserRole.ADMIN)
  @ApiBearerAuth("access-token")
  @ApiOperation({ summary: "List approved playgrounds (customer/admin only)" })
  list(@Query() query: ListPlaygroundsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    return this.playgroundsService.findAll(page, limit);
  }

  @Get(":id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER, UserRole.ADMIN)
  @ApiBearerAuth("access-token")
  @ApiOperation({ summary: "Get an approved playground by id (customer/admin only)" })
  detail(@Param("id") id: string) {
    return this.playgroundsService.findById(id);
  }
}
