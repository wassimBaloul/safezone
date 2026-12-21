import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { seedDemo } from '../src/seed/demo';
import { bootApp, createTestDatabase, PASSWORD, tokenFor } from './helpers';

describe('Analytics summary', () => {
  let app: INestApplication; let prisma: PrismaService;
  const api = () => request(app.getHttpServer()); const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  beforeAll(async () => {
    app = await bootApp(await createTestDatabase('safezone_test_analytics')); prisma = app.get(PrismaService); await seedDemo(prisma, PASSWORD);
    const mk = async (emp: string, code: string, body: any) => { const z = await prisma.zone.findFirstOrThrow({ where: { code } });
      await api().post('/api/v1/incidents').set(auth(await tokenFor(app, emp))).set('Idempotency-Key', randomUUID()).send({ ...body, buildingId: z.buildingId, floorId: z.floorId, departmentId: z.departmentId, zoneId: z.id }).expect(201); };
    await mk('EMP-4092', 'SZ-BA-F2-PRO-Z02', { category: 'MACHINE_MALFUNCTION', severity: 'LOW', description: 'x' });
    await mk('EMP-4092', 'SZ-BA-F2-PRO-Z03', { category: 'ELECTRICAL', severity: 'HIGH', description: 'x' });
    await mk('EMP-4092', 'SZ-BA-F2-PRO-Z04', { category: 'GAS_LEAK', severity: 'CRITICAL' });
    await mk('EMP-3102', 'SZ-BB-F1-STO-Z01', { category: 'WATER_LEAKAGE', severity: 'LOW', description: 'x' });
  });
  afterAll(async () => { await app.close(); });

  it('requires analytics:view', async () => {
    await api().get('/api/v1/analytics/summary').expect(401);
    await api().get('/api/v1/analytics/summary').set(auth(await tokenFor(app, 'EMP-4092'))).expect(403);
    await api().get('/api/v1/analytics/summary').set(auth(await tokenFor(app, 'EMP-2181'))).expect(403); // supervisor
  });
  it('returns organization-wide numbers for an all-buildings manager', async () => {
    const r = (await api().get('/api/v1/analytics/summary?period=month').set(auth(await tokenFor(app, 'EMP-1024'))).expect(200)).body;
    expect(r).toMatchObject({ totalIncidents: 4, pendingReview: 4, highPriorityPending: 2, resolved: 0, activeEmergencies: 1 });
    expect(r.bySeverity).toEqual({ LOW: 2, HIGH: 1, CRITICAL: 1 });
    expect(r.byCategory.GAS_LEAK).toBe(1);
  });
  it('rejects bad periods and keeps organizations apart', async () => {
    await api().get('/api/v1/analytics/summary?period=decade').set(auth(await tokenFor(app, 'EMP-1024'))).expect(400);
    const role = await prisma.role.findFirstOrThrow({ where: { key: 'SAFETY_MANAGER' } });
    const org2 = await prisma.organization.create({ data: { name: 'Other', slug: 'other-an' } });
    await prisma.user.create({ data: { organizationId: org2.id, roleId: role.id, employeeCode: 'S1', email: 's1@other.example', fullName: 'S', passwordHash: (await prisma.user.findFirstOrThrow()).passwordHash, allBuildings: true } });
    const r = (await api().get('/api/v1/analytics/summary').set(auth(await tokenFor(app, 's1@other.example'))).expect(200)).body;
    expect(r.totalIncidents).toBe(0); expect(r.activeEmergencies).toBe(0);
  });
});
