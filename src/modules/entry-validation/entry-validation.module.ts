import { Module } from "@nestjs/common";
import { EntryValidationController } from "./entry-validation.controller";
import { EntryValidationService } from "./entry-validation.service";

@Module({
  controllers: [EntryValidationController],
  providers: [EntryValidationService]
})
export class EntryValidationModule {}
