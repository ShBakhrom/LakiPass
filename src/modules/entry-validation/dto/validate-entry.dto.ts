import { IsString } from "class-validator";

export class ValidateEntryDto {
  @IsString()
  qrPayload!: string;
}
