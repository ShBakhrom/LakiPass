import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module";
import { createCorsOptions } from "./common/http/cors-options";
import { registerHttpInfrastructure } from "./common/http/register-http-infrastructure";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);

  registerHttpInfrastructure(app);
  app.enableCors(createCorsOptions());
  app.setGlobalPrefix("api");
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidUnknownValues: true
    })
  );

  const enableDocs =
    process.env.NODE_ENV !== "production" ||
    process.env.API_DOCS_ENABLED === "true";

  if (enableDocs) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle("LakiPass API")
      .setDescription(
        "REST API for LakiPass. Error responses include statusCode, message, path, requestId, and timestamp."
      )
      .setVersion("0.1.0")
      .addBearerAuth(
        { type: "http", scheme: "bearer", bearerFormat: "JWT" },
        "access-token"
      )
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup("docs", app, document);
  }

  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port);
}

void bootstrap();
