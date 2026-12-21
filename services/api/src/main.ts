import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { env } from './config/env';

// Local development: read services/api/.env if present (Node >= 20.12). In production the host provides real environment variables.
try { process.loadEnvFile('.env'); } catch { /* no .env file: use the process environment */ }

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  await app.listen(env().PORT);
}
bootstrap();
