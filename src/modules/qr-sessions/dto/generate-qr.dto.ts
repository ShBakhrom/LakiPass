import { IsString } from "class-validator";

export class GenerateQrDto {
  @IsString()
  playgroundId!: string;
}
