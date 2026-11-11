import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { GraphqlAwarePrismaClientExceptionFilter } from './common/filters/graphql-aware-prisma-client-exception.filter';
import { AppModule } from './app.module';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { Logger } from 'nestjs-pino';
import { json, urlencoded } from 'express';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { DomainExceptionFilter } from './common/filters/domain-exception.filter';
import { UnexpectedExceptionFilter } from './common/filters/unexpected-exception.filter';
import type { CorsConfig, NestConfig, SwaggerConfig } from './common/configs/config.interface';
import { HttpBodyLimit } from './common/configs/http-body.constants';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    bodyParser: false,
  });

  // Logger
  app.useLogger(app.get(Logger));

  // Security
  app.use(helmet());
  app.use(cookieParser());
  app.use(json({ limit: HttpBodyLimit.json }));
  app.use(urlencoded({ extended: true, limit: HttpBodyLimit.urlEncoded }));
  app.setGlobalPrefix('api');

  // Validation
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true, // Enable transformation
      transformOptions: {
        enableImplicitConversion: false,
      },
      whitelist: true, // Remove properties that are not in the DTO
      forbidNonWhitelisted: true,
    }),
  );

  // enable shutdown hook
  app.enableShutdownHooks();

  // Prisma Client Exception Filter for unhandled exceptions
  const { httpAdapter } = app.get(HttpAdapterHost);

  app.useGlobalFilters(
    new UnexpectedExceptionFilter(),
    new GraphqlAwarePrismaClientExceptionFilter(httpAdapter),
    new DomainExceptionFilter(),
    new HttpExceptionFilter(),
  );

  const configService = app.get(ConfigService);
  const nestConfig = configService.get<NestConfig>('nest');
  const corsConfig = configService.get<CorsConfig>('cors');
  const swaggerConfig = configService.get<SwaggerConfig>('swagger');

  // Swagger Api
  if (swaggerConfig.enabled) {
    const options = new DocumentBuilder()
      .setTitle(swaggerConfig.title || 'Nestjs')
      .setDescription(swaggerConfig.description || 'The nestjs API description')
      .setVersion(swaggerConfig.version || '1.0')
      .addBearerAuth() // Added this since I saw @ApiBearerAuth() earlier
      .build();
    const document = SwaggerModule.createDocument(app, options);

    SwaggerModule.setup(swaggerConfig.path || 'api', app, document);
  }

  // Cors
  if (corsConfig.enabled) {
    app.enableCors({
      origin: corsConfig.origins,
      credentials: corsConfig.credentials,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
    });
  }

  const port = process.env.PORT || nestConfig.port || 3000;

  await app.listen(port);
  app.get(Logger).log(`🚀 Application is running on: http://localhost:${port}/api`);
  if (swaggerConfig.enabled) {
    app.get(Logger).log(`🚀 Swagger is running on: http://localhost:${port}/${swaggerConfig.path}`);
  }
}

bootstrap();
