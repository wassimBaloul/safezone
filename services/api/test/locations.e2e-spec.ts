import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { seedDemo } from '../src/seed/demo';
import { bootApp, createTestDatabase, hash, PASSWORD, tokenFor } from './helpers';

describe('Locations & QR', () => {
  let app: INestApplication; let prisma: PrismaService;
  const api = () => request(app.getHttpServer());
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  beforeAll(async () => {
    app = await bootApp(await createTestDatabase('safezone_test_locations'));
    prisma = app.get(PrismaService);
    await seedDemo(prisma, PASSWORD);
  });
  afterAll(async () => { await app.close(); });

  it('worker tree is limited to assigned buildings and never exposes QR tokens', async () => {
    const t = await tokenFor(app, 'EMP-4092');
    const res = await api().get('/api/v1/locations/tree').set(auth(t)).expect(200);
    expect(res.body.map((b: any) => b.code)).toEqual(['A']);
    expect(JSON.stringify(res.body)).not.toContain('szqr_');
    const owner = await tokenFor(app, 'owner@plantnorth.com');
    expect((await api().get('/api/v1/locations/tree').set(auth(owner)).expect(200)).body).toHaveLength(3);
  });

  it('resolves a QR code to the full hierarchy', async () => {
    const zone = await prisma.zone.findFirstOrThrow({ where: { code: 'SZ-BA-F2-PRO-Z04' } });
    const t = await tokenFor(app, 'EMP-4092');
    const res = await api().post('/api/v1/locations/resolve-qr').set(auth(t)).send({ token: 'safezone://zone/' + zone.qrToken }).expect(200);
    expect(res.body.zoneId).toBe(zone.id);
    expect(res.body.breadcrumb).toBe('Building A — Main Assembly • Floor 2 — Upper Production • Production • Zone 04 — Gas Manifold');
  });

  it('QR: unknown -> 404, other building -> 403, other organization -> 404', async () => {
    const t = await tokenFor(app, 'EMP-4092');
    await api().post('/api/v1/locations/resolve-qr').set(auth(t)).send({ token: 'szqr_doesnotexist12345' }).expect(404);
    const bZone = await prisma.zone.findFirstOrThrow({ where: { building: { code: 'B' } } });
    await api().post('/api/v1/locations/resolve-qr').set(auth(t)).send({ token: bZone.qrToken }).expect(403);

    const role = await prisma.role.findFirstOrThrow({ where: { key: 'ADMIN' } });
    const org2 = await prisma.organization.create({ data: { name: 'Org2', slug: 'org2' } });
    await prisma.user.create({ data: { organizationId: org2.id, roleId: role.id, employeeCode: 'X1', email: 'x1@org2.example', fullName: 'X', passwordHash: await hash(PASSWORD), allBuildings: true } });
    const t2 = await tokenFor(app, 'x1@org2.example');
    await api().post('/api/v1/locations/resolve-qr').set(auth(t2)).send({ token: bZone.qrToken }).expect(404);
    // IDOR on management endpoints
    await api().patch(`/api/v1/locations/buildings/${bZone.buildingId}`).set(auth(t2)).send({ name: 'pwned' }).expect(404);
    await api().get(`/api/v1/locations/zones/${bZone.id}/qr`).set(auth(t2)).expect(404);
  });

  it('only location managers can change the hierarchy; full create flow + QR rotation', async () => {
    const worker = await tokenFor(app, 'EMP-4092');
    await api().post('/api/v1/locations/buildings').set(auth(worker)).send({ name: 'X', code: 'X' }).expect(403);

    const owner = await tokenFor(app, 'owner@plantnorth.com');
    const b = (await api().post('/api/v1/locations/buildings').set(auth(owner)).send({ name: 'Building D — Annex', code: 'D' }).expect(201)).body;
    await api().post('/api/v1/locations/buildings').set(auth(owner)).send({ name: 'dup', code: 'D' }).expect(409);
    const f = (await api().post(`/api/v1/locations/buildings/${b.id}/floors`).set(auth(owner)).send({ level: 1, name: 'Floor 1' }).expect(201)).body;
    const d = (await api().post(`/api/v1/locations/floors/${f.id}/departments`).set(auth(owner)).send({ name: 'Welding' }).expect(201)).body;
    const z = (await api().post(`/api/v1/locations/departments/${d.id}/zones`).set(auth(owner)).send({ name: 'Zone 01', code: 'SZ-BD-F1-Z01' }).expect(201)).body;
    const qr1 = (await api().get(`/api/v1/locations/zones/${z.id}/qr`).set(auth(owner)).expect(200)).body.payload;
    expect(qr1).toMatch(/^safezone:\/\/zone\/szqr_/);
    const qr2 = (await api().post(`/api/v1/locations/zones/${z.id}/qr/rotate`).set(auth(owner)).expect(200)).body.payload;
    expect(qr2).not.toBe(qr1);
    await api().post('/api/v1/locations/resolve-qr').set(auth(owner)).send({ token: qr1 }).expect(404); // old printed code is dead
    await api().post('/api/v1/locations/resolve-qr').set(auth(owner)).send({ token: qr2 }).expect(200);
    // safe delete: assigned employees block deletion
    const owner_u = await prisma.user.findFirstOrThrow({ where: { email: 'owner@plantnorth.com' } });
    await prisma.employeeAssignment.create({ data: { userId: owner_u.id, buildingId: b.id } });
    await api().delete(`/api/v1/locations/buildings/${b.id}`).set(auth(owner)).expect(409);
    await prisma.employeeAssignment.deleteMany({ where: { buildingId: b.id } });
    await api().delete(`/api/v1/locations/buildings/${b.id}`).set(auth(owner)).expect(204);
  });
});
