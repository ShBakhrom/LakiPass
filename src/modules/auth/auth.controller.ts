import { Body, Controller, Get, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { AuthService } from "./auth.service";
import { CompleteSignupDto } from "./dto/complete-signup.dto";
import { LoginDto } from "./dto/login.dto";
import { RefreshTokenDto } from "./dto/refresh-token.dto";
import { RequestOtpDto } from "./dto/request-otp.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { UpdateProfileDto } from "./dto/update-profile.dto";
import { VerifyOtpDto } from "./dto/verify-otp.dto";
import { JwtUser } from "./types/jwt-user.type";

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post("signup/otp/request")
  requestSignupOtp(@Body() body: RequestOtpDto) {
    return this.authService.requestSignupOtp(body);
  }

  @Post("signup/otp/verify")
  verifySignupOtp(@Body() body: VerifyOtpDto) {
    return this.authService.verifySignupOtp(body);
  }

  @Post("signup/complete")
  completeSignup(@Body() body: CompleteSignupDto) {
    return this.authService.completeSignup(body);
  }

  @Post("login")
  login(@Body() body: LoginDto) {
    return this.authService.login(body);
  }

  @Post("password/otp/request")
  requestPasswordResetOtp(@Body() body: RequestOtpDto) {
    return this.authService.requestPasswordResetOtp(body);
  }

  @Post("password/otp/verify")
  verifyPasswordResetOtp(@Body() body: VerifyOtpDto) {
    return this.authService.verifyPasswordResetOtp(body);
  }

  @Post("password/reset")
  resetPassword(@Body() body: ResetPasswordDto) {
    return this.authService.resetPassword(body);
  }

  @Post("refresh")
  refresh(@Body() body: RefreshTokenDto) {
    return this.authService.refresh(body);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("access-token")
  @Post("logout")
  logout(@Req() req: { user: JwtUser }) {
    return this.authService.logout(req.user.sub);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("access-token")
  @Get("me")
  me(@Req() req: { user: JwtUser }) {
    return this.authService.me(req.user.sub);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("access-token")
  @Post("profile")
  updateProfile(@Req() req: { user: JwtUser }, @Body() body: UpdateProfileDto) {
    return this.authService.updateProfile(req.user.sub, body);
  }
}
