import { UserRole } from "@prisma/client";

export type JwtUser = {
  sub: string;
  role: UserRole;
  email?: string;
  phone?: string;
};
