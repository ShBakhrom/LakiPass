import { IsString, MinLength } from "class-validator";

export class ResetPasswordDto {
  @IsString()
  phone!: string;

  @IsString()
  @MinLength(8)
  newPassword!: string;
}
