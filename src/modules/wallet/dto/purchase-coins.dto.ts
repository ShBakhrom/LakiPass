import { ApiProperty } from "@nestjs/swagger";
import { IsString } from "class-validator";

export class PurchaseCoinsDto {
  @ApiProperty({ description: "Coin package id" })
  @IsString()
  packageId!: string;
}
