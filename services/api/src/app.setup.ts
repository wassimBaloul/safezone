import { INestApplication } from '@nestjs/common';
import helmet from 'helmet';
import { env } from './config/env';

export function configureApp(app: INestApplication) {
  app.use(helmet());
  const origins = env().CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);
  app.enableCors({ origin: origins.length ? origins : false, credentials: false });
  app.setGlobalPrefix('api/v1');
}
