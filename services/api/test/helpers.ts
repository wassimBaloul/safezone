import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { execFileSync } from 'child_process';
import * as argon2 from 'argon2';
import request from 'supertest';
import { Client } from 'pg';

export const PASSWORD = 'Test-Passw0rd-123!';
const ADMIN_URL = process.env.TEST_ADMIN_DATABASE_URL ?? 'postgresql://safezone:devpass@localhost:5432/postgres';

export async function createTestDatabase(name: string): Promise<string> {
  const c = new Client({ connectionString: ADMIN_URL });
  await c.connect();
  await c.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await c.query(`CREATE DATABASE ${name}`);
  await c.end();
  const url = ADMIN_URL.replace(/\/[^/]*$/, `/${name}`);
  execFileSync('node', ['scripts/migrate.mjs'], { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' });
  return url;
}

export async function bootApp(databaseUrl: string): Promise<INestApplication> {
  process.env.NODE_ENV = 'test';
  process.env.RATE_LIMIT_DISABLED = 'true';
  process.env.DATABASE_URL = databaseUrl;
  process.env.JWT_ACCESS_SECRET = 'test-secret-test-secret-test-secret-123456';
  const { resetEnvCache } = await import('../src/config/env');
  resetEnvCache();
  const { AppModule } = await import('../src/app.module');
  const { configureApp } = await import('../src/app.setup');
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = mod.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

export async function loginAs(app: INestApplication, identifier: string, password = PASSWORD) {
  const res = await request(app.getHttpServer()).post('/api/v1/auth/login').send({ identifier, password });
  return res;
}
export async function tokenFor(app: INestApplication, identifier: string) {
  const res = await loginAs(app, identifier);
  if (res.status !== 200) throw new Error(`login failed for ${identifier}: ${res.status}`);
  return res.body.tokens.accessToken as string;
}
export const hash = (p: string) => argon2.hash(p, { type: argon2.argon2id });
