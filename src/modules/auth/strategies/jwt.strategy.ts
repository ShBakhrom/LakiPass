import { UserRole } from "@prisma/client";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { JwtUser } from "../types/jwt-user.type";

type JwtPayload = {
  sub: string;
  role: UserRole;
  email?: string;
  phone?: string;
};

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(configService: ConfigService) {
    const secretOrKey = configService.get<string>("JWT_ACCESS_SECRET");
    if (!secretOrKey) {
      throw new Error("JWT_ACCESS_SECRET is not configured");
    }

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey
    });
  }

  validate(payload: JwtPayload): JwtUser {
    return {
      sub: payload.sub,
      role: payload.role,
      email: payload.email,
      phone: payload.phone
    };
  }
}
