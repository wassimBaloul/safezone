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

export async function bootApp(databaseUrl: string, opts: { push?: unknown } = {}): Promise<INestApplication> {
  process.env.NODE_ENV = 'test';
  process.env.RATE_LIMIT_DISABLED = 'true';
  process.env.STORAGE_DRIVER = 'local';
  process.env.STORAGE_LOCAL_DIR = process.env.STORAGE_LOCAL_DIR ?? require('path').join(require('os').tmpdir(), 'safezone-test-storage');
  process.env.DATABASE_URL = databaseUrl;
  process.env.JWT_ACCESS_SECRET = 'test-secret-test-secret-test-secret-123456';
  const { resetEnvCache } = await import('../src/config/env');
  resetEnvCache();
  const { AppModule } = await import('../src/app.module');
  const { configureApp } = await import('../src/app.setup');
  const { PUSH_PROVIDER } = await import('../src/push/push.provider');
  const builder = Test.createTestingModule({ imports: [AppModule] });
  // Tests never talk to a real push service; they inject a fake that records every message.
  builder.overrideProvider(PUSH_PROVIDER).useValue(opts.push ?? new FakePush());
  const mod = await builder.compile();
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

export class FakePush {
  sent: { to: string; title: string; body: string; data: any; emergency: boolean }[] = [];
  failTokens = new Set<string>();
  permanentTokens = new Set<string>();
  receipts = new Map<string, { status: 'ok' | 'error'; error?: string; permanent?: boolean }>();
  private n = 0;
  async send(messages: any[]) {
    return messages.map((m) => {
      if (this.permanentTokens.has(m.to)) return { ok: false, error: 'DeviceNotRegistered', permanent: true };
      if (this.failTokens.has(m.to)) return { ok: false, error: 'provider unavailable' };
      this.sent.push(m);
      return { ok: true, ticketId: `ticket-${++this.n}` };
    });
  }
  async getReceipts(ids: string[]) { return new Map(ids.filter((i) => this.receipts.has(i)).map((i) => [i, this.receipts.get(i)!])); }
}
