import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { seedDemo } from '../src/seed/demo';
import { bootApp, createTestDatabase, hash, loginAs, PASSWORD, tokenFor } from './helpers';

describe('Auth, RBAC and organization isolation', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    const url = await createTestDatabase('safezone_test_auth');
    app = await bootApp(url);
    prisma = app.get(PrismaService);
    await seedDemo(prisma, PASSWORD);
  });
  afterAll(async () => { await app.close(); });

  it('rejects unauthenticated access to private routes', async () => {
    await api().get('/api/v1/auth/me').expect(401);
    await api().get('/api/v1/users').expect(401);
  });

  it('health is public', async () => { await api().get('/api/v1/health').expect(200); });

  it('logs in with work email and with employee code', async () => {
    const a = await loginAs(app, 'm.vance@plantnorth.com');
    expect(a.status).toBe(200);
    expect(a.body.user.role).toBe('WORKER');
    expect(a.body.user.passwordHash).toBeUndefined();
    expect(a.body.user.permissions).toEqual(expect.arrayContaining(['incident:create', 'emergency:acknowledge']));
    expect(a.body.user.permissions).not.toContain('user:manage');
    expect(a.body.user.buildings[0]).toMatchObject({ code: 'A' });
    expect(a.body.user.organization.emergencyOfflineProcedure).toMatch(/Assembly Point/);
    expect(a.body.user.department).toMatchObject({ name: 'Production', buildingName: 'Building A — Main Assembly' });
    const b = await loginAs(app, 'EMP-4092');
    expect(b.status).toBe(200);
  });

  it('gives identical errors for unknown user and wrong password', async () => {
    const x = await loginAs(app, 'nobody@plantnorth.com', 'whatever-whatever');
    const y = await loginAs(app, 'm.vance@plantnorth.com', 'wrong-password-123');
    expect(x.status).toBe(401); expect(y.status).toBe(401);
    expect(x.body).toEqual(y.body);
  });

  it('locks the account after repeated failures', async () => {
    for (let i = 0; i < 5; i++) await loginAs(app, 't.novak@plantnorth.com', 'bad-bad-bad-bad');
    const res = await loginAs(app, 't.novak@plantnorth.com'); // correct password, but locked
    expect(res.status).toBe(401);
  });

  it('rotates refresh tokens and revokes the family on reuse', async () => {
    const login = await loginAs(app, 'l.fischer@plantnorth.com');
    const r1 = login.body.tokens.refreshToken;
    const rotated = await api().post('/api/v1/auth/refresh').send({ refreshToken: r1 }).expect(200);
    expect(rotated.body.refreshToken).not.toBe(r1);
    // replaying the old token is treated as theft ...
    await api().post('/api/v1/auth/refresh').send({ refreshToken: r1 }).expect(401);
    // ... and kills the legitimately rotated token too
    await api().post('/api/v1/auth/refresh').send({ refreshToken: rotated.body.refreshToken }).expect(401);
  });

  it('logout revokes the refresh token', async () => {
    const login = await loginAs(app, 'p.raman@plantnorth.com');
    const rt = login.body.tokens.refreshToken;
    await api().post('/api/v1/auth/logout').send({ refreshToken: rt }).expect(204);
    await api().post('/api/v1/auth/refresh').send({ refreshToken: rt }).expect(401);
  });

  it('forgot-password does not reveal whether an account exists', async () => {
    const a = await api().post('/api/v1/auth/forgot-password').send({ identifier: 'm.vance@plantnorth.com' }).expect(202);
    const b = await api().post('/api/v1/auth/forgot-password').send({ identifier: 'ghost@plantnorth.com' }).expect(202);
    expect(a.body).toEqual(b.body);
  });

  it('enforces RBAC on the backend: worker forbidden, admin allowed', async () => {
    const worker = await tokenFor(app, 'EMP-4092');
    await api().get('/api/v1/users').set('Authorization', `Bearer ${worker}`).expect(403);
    const admin = await tokenFor(app, 'owner@plantnorth.com');
    const res = await api().get('/api/v1/users').set('Authorization', `Bearer ${admin}`).expect(200);
    expect(res.body.length).toBeGreaterThanOrEqual(9);
  });

  it('isolates organizations: admins cannot list or modify another org\'s users', async () => {
    const roles = await prisma.role.findMany();
    const adminRole = roles.find((r) => r.key === 'ADMIN')!;
    const other = await prisma.organization.create({ data: { name: 'Other Corp', slug: 'other-corp' } });
    const outsider = await prisma.user.create({ data: { organizationId: other.id, roleId: adminRole.id, employeeCode: 'EMP-9000', email: 'admin@other.example', fullName: 'Other Admin', passwordHash: await hash(PASSWORD), allBuildings: true } });

    const admin = await tokenFor(app, 'owner@plantnorth.com');
    const list = await api().get('/api/v1/users').set('Authorization', `Bearer ${admin}`).expect(200);
    expect(list.body.find((u: any) => u.id === outsider.id)).toBeUndefined();
    await api().patch(`/api/v1/users/${outsider.id}/active`).set('Authorization', `Bearer ${admin}`).send({ isActive: false }).expect(404);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: outsider.id } })).isActive).toBe(true);
  });

  it('deactivation takes effect immediately and kills sessions', async () => {
    const worker = await loginAs(app, 'i.duarte@plantnorth.com');
    const at = worker.body.tokens.accessToken;
    await api().get('/api/v1/auth/me').set('Authorization', `Bearer ${at}`).expect(200);
    const admin = await tokenFor(app, 'owner@plantnorth.com');
    await api().patch(`/api/v1/users/${worker.body.user.id}/active`).set('Authorization', `Bearer ${admin}`).send({ isActive: false }).expect(200);
    await api().get('/api/v1/auth/me').set('Authorization', `Bearer ${at}`).expect(401);
    await api().post('/api/v1/auth/refresh').send({ refreshToken: worker.body.tokens.refreshToken }).expect(401);
    expect((await loginAs(app, 'i.duarte@plantnorth.com')).status).toBe(401);
  });

  it('rejects a forged token signed with another secret', async () => {
    const jwt = require('jsonwebtoken');
    const forged = jwt.sign({ sub: (await prisma.user.findFirstOrThrow()).id }, 'wrong-secret-wrong-secret-wrong-secret');
    await api().get('/api/v1/auth/me').set('Authorization', `Bearer ${forged}`).expect(401);
  });

  it('rate-limits login attempts when throttling is enabled', async () => {
    process.env.RATE_LIMIT_DISABLED = 'false';
    try {
      const statuses: number[] = [];
      for (let i = 0; i < 12; i++) statuses.push((await loginAs(app, 'ghost@plantnorth.com', 'bad-bad-bad-bad')).status);
      expect(statuses).toContain(429);
    } finally { process.env.RATE_LIMIT_DISABLED = 'true'; }
  });
});
