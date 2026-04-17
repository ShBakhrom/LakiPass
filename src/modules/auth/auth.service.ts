import { UserRole } from "@prisma/client";
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { compare, hash } from "bcryptjs";
import { PrismaService } from "../prisma/prisma.service";
import { CompleteSignupDto } from "./dto/complete-signup.dto";
import { LoginDto } from "./dto/login.dto";
import { RefreshTokenDto } from "./dto/refresh-token.dto";
import { RequestOtpDto } from "./dto/request-otp.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { UpdateProfileDto } from "./dto/update-profile.dto";
import { VerifyOtpDto } from "./dto/verify-otp.dto";

type TokenPair = {
  accessToken: string;
  refreshToken: string;
};

type OtpState = {
  code: string;
  expiresAtMs: number;
  sentAtMs: number;
  attempts: number;
};

type AuthUserLike = {
  id: string;
  email: string | null;
  phone: string | null;
  role: UserRole;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  passwordHash?: string | null;
  refreshTokenHash?: string | null;
  fullName?: string | null;
  isProfileCompleted?: boolean;
};

@Injectable()
export class AuthService {
  private readonly signupOtpStore = new Map<string, OtpState>();
  private readonly passwordResetOtpStore = new Map<string, OtpState>();
  private readonly signupVerifiedStore = new Map<string, number>();
  private readonly passwordResetVerifiedStore = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService
  ) {}

  async requestSignupOtp(input: RequestOtpDto) {
    const phone = this.normalizeUzPhone(input.phone);
    const existingUser = await this.prisma.user.findUnique({
      where: { phone }
    });
    if (existingUser) {
      throw new BadRequestException("User with this phone already exists");
    }

    return {
      phone,
      ...this.generateAndStoreOtp(phone, this.signupOtpStore)
    };
  }

  async verifySignupOtp(input: VerifyOtpDto) {
    const phone = this.normalizeUzPhone(input.phone);
    this.verifyOtpAndMark(phone, input.code, this.signupOtpStore);

    return {
      phone,
      signupVerified: true,
      verificationExpiresInSeconds: this.verificationTtlSeconds()
    };
  }

  async completeSignup(input: CompleteSignupDto) {
    const phone = this.normalizeUzPhone(input.phone);
    const verificationExpiresAt = this.signupVerifiedStore.get(phone);
    if (!verificationExpiresAt || verificationExpiresAt < Date.now()) {
      this.signupVerifiedStore.delete(phone);
      throw new UnauthorizedException(
        "Phone is not OTP-verified for signup or verification has expired"
      );
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { phone }
    });
    if (existingUser) {
      throw new BadRequestException("User with this phone already exists");
    }

    if (input.email) {
      const existingEmail = await this.prisma.user.findUnique({
        where: { email: input.email }
      });
      if (existingEmail) {
        throw new BadRequestException("Email is already in use");
      }
    }

    const passwordHash = await hash(input.password, 10);
    const user = (await this.prisma.user.create({
      data: {
        phone,
        email: input.email,
        fullName: input.fullName,
        isProfileCompleted: true,
        passwordHash,
        role: UserRole.CUSTOMER,
        wallet: {
          create: { balance: 0 }
        }
      } as any
    })) as unknown as AuthUserLike;

    this.signupVerifiedStore.delete(phone);

    const tokens = await this.generateTokenPair({
      userId: user.id,
      role: user.role,
      email: user.email ?? undefined,
      phone: user.phone ?? undefined
    });

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        refreshTokenHash: await hash(tokens.refreshToken, 10)
      } as any
    });

    return {
      user: this.publicUser(user),
      ...tokens
    };
  }

  async login(input: LoginDto) {
    const phone = this.normalizeUzPhone(input.phone);
    const user = (await this.prisma.user.findUnique({
      where: { phone }
    })) as unknown as AuthUserLike | null;
    if (!user) {
      throw new UnauthorizedException("Invalid phone or password");
    }

    const passwordMatches = await compare(input.password, user.passwordHash ?? "");
    if (!passwordMatches) {
      throw new UnauthorizedException("Invalid phone or password");
    }

    const tokens = await this.generateTokenPair({
      userId: user.id,
      role: user.role,
      email: user.email ?? undefined,
      phone: user.phone ?? undefined
    });

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        refreshTokenHash: await hash(tokens.refreshToken, 10)
      } as any
    });

    return {
      user: this.publicUser(user),
      ...tokens
    };
  }

  async requestPasswordResetOtp(input: RequestOtpDto) {
    const phone = this.normalizeUzPhone(input.phone);
    const user = (await this.prisma.user.findUnique({
      where: { phone }
    })) as unknown as AuthUserLike | null;
    if (!user) {
      throw new BadRequestException("User with this phone does not exist");
    }

    return {
      phone,
      ...this.generateAndStoreOtp(phone, this.passwordResetOtpStore)
    };
  }

  async verifyPasswordResetOtp(input: VerifyOtpDto) {
    const phone = this.normalizeUzPhone(input.phone);
    this.verifyOtpAndMark(phone, input.code, this.passwordResetOtpStore, true);

    return {
      phone,
      passwordResetVerified: true,
      verificationExpiresInSeconds: this.verificationTtlSeconds()
    };
  }

  async resetPassword(input: ResetPasswordDto) {
    const phone = this.normalizeUzPhone(input.phone);
    const verificationExpiresAt = this.passwordResetVerifiedStore.get(phone);
    if (!verificationExpiresAt || verificationExpiresAt < Date.now()) {
      this.passwordResetVerifiedStore.delete(phone);
      throw new UnauthorizedException(
        "Phone is not OTP-verified for password reset or verification has expired"
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { phone }
    });
    if (!user) {
      throw new BadRequestException("User with this phone does not exist");
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await hash(input.newPassword, 10),
        refreshTokenHash: null
      } as any
    });

    this.passwordResetVerifiedStore.delete(phone);

    return { success: true };
  }

  async refresh(input: RefreshTokenDto): Promise<TokenPair> {
    const refreshSecret = this.configService.get<string>("JWT_REFRESH_SECRET");
    if (!refreshSecret) {
      throw new Error("JWT_REFRESH_SECRET is not configured");
    }

    let payload: { sub: string; role: UserRole; email?: string; phone?: string };
    try {
      payload = await this.jwtService.verifyAsync(input.refreshToken, {
        secret: refreshSecret
      });
    } catch {
      throw new UnauthorizedException("Invalid refresh token");
    }

    const user = (await this.prisma.user.findUnique({
      where: { id: payload.sub }
    })) as unknown as AuthUserLike | null;

    if (!user || !user.refreshTokenHash) {
      throw new UnauthorizedException("Invalid refresh token");
    }

    const refreshMatches = await compare(input.refreshToken, user.refreshTokenHash);
    if (!refreshMatches) {
      throw new UnauthorizedException("Invalid refresh token");
    }

    const tokens = await this.generateTokenPair({
      userId: user.id,
      role: user.role,
      email: user.email ?? undefined,
      phone: user.phone ?? undefined
    });

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        refreshTokenHash: await hash(tokens.refreshToken, 10)
      } as any
    });

    return tokens;
  }

  async logout(userId: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        refreshTokenHash: null
      } as any
    });
  }

  async me(userId: string) {
    const user = (await this.prisma.user.findUnique({
      where: { id: userId }
    })) as unknown as AuthUserLike | null;

    if (!user) {
      throw new UnauthorizedException("User not found");
    }

    return this.publicUser(user);
  }

  async updateProfile(userId: string, input: UpdateProfileDto) {
    const user = (await this.prisma.user.findUnique({
      where: { id: userId }
    })) as unknown as AuthUserLike | null;

    if (!user) {
      throw new UnauthorizedException("User not found");
    }

    if (input.email) {
      const emailOwner = await this.prisma.user.findFirst({
        where: {
          email: input.email,
          id: { not: userId }
        }
      });
      if (emailOwner) {
        throw new BadRequestException("Email is already in use");
      }
    }

    const updated = (await this.prisma.user.update({
      where: { id: userId },
      data: {
        fullName: input.fullName,
        email: input.email ?? user.email,
        isProfileCompleted: true
      } as any
    })) as unknown as AuthUserLike;

    return this.publicUser(updated);
  }

  private generateAndStoreOtp(
    phone: string,
    store: Map<string, OtpState>
  ): {
    expiresInSeconds: number;
    resendAfterSeconds: number;
    mockOtpCode: string;
  } {
    const now = Date.now();
    const otpTtlSeconds = Number(this.configService.get("OTP_TTL_SECONDS") ?? 120);
    const resendCooldownSeconds = Number(
      this.configService.get("OTP_RESEND_COOLDOWN_SECONDS") ?? 30
    );

    const currentOtp = store.get(phone);
    if (
      currentOtp &&
      now - currentOtp.sentAtMs < resendCooldownSeconds * 1000 &&
      currentOtp.expiresAtMs > now
    ) {
      const waitSeconds = Math.ceil(
        (resendCooldownSeconds * 1000 - (now - currentOtp.sentAtMs)) / 1000
      );
      throw new HttpException(
        `Please wait ${waitSeconds} seconds before requesting another OTP`,
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    const code = this.generateOtpCode();
    store.set(phone, {
      code,
      sentAtMs: now,
      expiresAtMs: now + otpTtlSeconds * 1000,
      attempts: 0
    });

    return {
      expiresInSeconds: otpTtlSeconds,
      resendAfterSeconds: resendCooldownSeconds,
      mockOtpCode: code
    };
  }

  private verifyOtpAndMark(
    phone: string,
    code: string,
    store: Map<string, OtpState>,
    isPasswordReset = false
  ): void {
    const otpMaxAttempts = Number(this.configService.get("OTP_MAX_ATTEMPTS") ?? 5);
    const state = store.get(phone);

    if (!state) {
      throw new UnauthorizedException("OTP is not requested or has expired");
    }

    if (state.expiresAtMs < Date.now()) {
      store.delete(phone);
      throw new UnauthorizedException("OTP has expired");
    }

    if (state.attempts >= otpMaxAttempts) {
      store.delete(phone);
      throw new HttpException(
        "OTP attempts exceeded",
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    if (state.code !== code) {
      state.attempts += 1;
      store.set(phone, state);
      throw new UnauthorizedException("Invalid OTP code");
    }

    store.delete(phone);
    const verificationExpiresAt =
      Date.now() + this.verificationTtlSeconds() * 1000;
    if (isPasswordReset) {
      this.passwordResetVerifiedStore.set(phone, verificationExpiresAt);
      return;
    }
    this.signupVerifiedStore.set(phone, verificationExpiresAt);
  }

  private async generateTokenPair(input: {
    userId: string;
    role: UserRole;
    email?: string;
    phone?: string;
  }): Promise<TokenPair> {
    const accessSecret = this.configService.get<string>("JWT_ACCESS_SECRET");
    const refreshSecret = this.configService.get<string>("JWT_REFRESH_SECRET");
    const accessTtl = this.configService.get<string>("JWT_ACCESS_TTL") ?? "15m";
    const refreshTtl =
      this.configService.get<string>("JWT_REFRESH_TTL") ?? "30d";

    if (!accessSecret || !refreshSecret) {
      throw new Error("JWT secrets are not configured");
    }

    const payload = {
      sub: input.userId,
      role: input.role,
      email: input.email,
      phone: input.phone
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: accessSecret,
        expiresIn: accessTtl
      }),
      this.jwtService.signAsync(payload, {
        secret: refreshSecret,
        expiresIn: refreshTtl
      })
    ]);

    return { accessToken, refreshToken };
  }

  private publicUser(user: AuthUserLike) {
    return {
      id: user.id,
      email: user.email,
      phone: user.phone,
      fullName: user.fullName ?? null,
      isProfileCompleted: user.isProfileCompleted ?? false,
      role: user.role,
      status: user.status,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt
    };
  }

  private normalizeUzPhone(phone: string): string {
    const digits = phone.replace(/[^\d+]/g, "");
    let normalized = digits;
    if (normalized.startsWith("998")) {
      normalized = `+${normalized}`;
    } else if (!normalized.startsWith("+998") && normalized.length === 9) {
      normalized = `+998${normalized}`;
    }

    if (!/^\+998\d{9}$/.test(normalized)) {
      throw new BadRequestException(
        "Phone must be a valid Uzbekistan number (+998XXXXXXXXX)"
      );
    }

    return normalized;
  }

  private generateOtpCode(): string {
    const fixedOtpCode = this.configService.get<string>("OTP_FIXED_CODE")?.trim();
    const isNonProduction = (process.env.NODE_ENV ?? "development") !== "production";
    if (isNonProduction && fixedOtpCode && /^\d{6}$/.test(fixedOtpCode)) {
      return fixedOtpCode;
    }
    return String(Math.floor(100000 + Math.random() * 900000));
  }

  private verificationTtlSeconds(): number {
    return Number(this.configService.get("OTP_VERIFIED_TTL_SECONDS") ?? 600);
  }
}
