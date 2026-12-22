import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { seedDemo } from '../src/seed/demo';
import { bootApp, createTestDatabase, hash, PASSWORD, tokenFor } from './helpers';

describe('Incidents, severity, recipients and emergency creation', () => {
  let app: INestApplication; let prisma: PrismaService;
  const api = () => request(app.getHttpServer());
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const emailOf = async (name: string) => (await prisma.user.findFirstOrThrow({ where: { fullName: name } })).id;

  async function loc(code: string) {
    const z = await prisma.zone.findFirstOrThrow({ where: { code } });
    return { buildingId: z.buildingId, floorId: z.floorId, departmentId: z.departmentId, zoneId: z.id };
  }
  const report = (token: string, body: any, key: string = randomUUID()) => api().post('/api/v1/incidents').set(auth(token)).set('Idempotency-Key', key).send(body);
  const recipientsOf = async (incidentId: string, type?: string) =>
    new Set((await prisma.notification.findMany({ where: { incidentId, ...(type ? { type: type as any } : {}) } })).map((n) => n.userId));

  beforeAll(async () => {
    app = await bootApp(await createTestDatabase('safezone_test_incidents'));
    prisma = app.get(PrismaService);
    await seedDemo(prisma, PASSWORD);
  });
  afterAll(async () => { await app.close(); });

  it('suggests severity by category (suggestion only)', async () => {
    const t = await tokenFor(app, 'EMP-4092');
    const q = (c: string) => api().get('/api/v1/incidents/severity-suggestion').query({ category: c }).set(auth(t));
    expect((await q('GAS_LEAK')).body.suggested).toBe('CRITICAL');
    expect((await q('ELECTRICAL')).body.suggested).toBe('HIGH');
    expect((await q('MACHINE_MALFUNCTION')).body.suggested).toBe('LOW');
    await q('NOPE').expect(400);
  });

  it('TEST A: LOW machine malfunction notifies administrators only', async () => {
    const t = await tokenFor(app, 'EMP-4092');
    const res = await report(t, { category: 'MACHINE_MALFUNCTION', severity: 'LOW', description: 'Conveyor jammed', ...(await loc('SZ-BA-F2-PRO-Z02')) }).expect(201);
    expect(res.body.reference).toMatch(/^INC-\d{4}-\d{4}$/);
    expect(res.body.emergency).toBeNull();
    const r = await recipientsOf(res.body.id);
    expect(r).toEqual(new Set([await emailOf('Site Owner')]));
  });

  it('TEST B: HIGH electrical incident notifies administrators and safety managers', async () => {
    const t = await tokenFor(app, 'EMP-4092');
    const res = await report(t, { category: 'ELECTRICAL', severity: 'HIGH', description: 'Panel sparking', ...(await loc('SZ-BA-F2-PRO-Z03')) }).expect(201);
    expect(res.body.emergency).toBeNull();
    expect(await recipientsOf(res.body.id)).toEqual(new Set([await emailOf('Site Owner'), await emailOf('Elena Rostova')]));
  });

  it('lets the worker override the suggested severity and records both', async () => {
    const t = await tokenFor(app, 'EMP-4092');
    const res = await report(t, { category: 'GAS_LEAK', severity: 'HIGH', description: 'Faint smell, sensor normal', ...(await loc('SZ-BA-F2-PRO-Z01')) }).expect(201);
    expect(res.body.severity).toBe('HIGH'); expect(res.body.suggestedSeverity).toBe('CRITICAL');
    expect(res.body.emergency).toBeNull();
  });

  let criticalId: string; let emergencyId: string;
  it('TEST C: CRITICAL gas leak with minimal info targets every active user of Building A', async () => {
    const t = await tokenFor(app, 'EMP-4092');
    const res = await report(t, { category: 'GAS_LEAK', severity: 'CRITICAL', ...(await loc('SZ-BA-F2-PRO-Z04')) }).expect(201); // no description
    criticalId = res.body.id; emergencyId = res.body.emergency.id;
    const expected = new Set(await Promise.all(['Marcus Vance', 'Lena Fischer', 'Tomas Novak', 'Priya Raman', 'Elena Rostova', 'Site Owner'].map(emailOf)));

    const ev = await prisma.emergencyEvent.findUniqueOrThrow({ where: { id: emergencyId }, include: { recipients: true } });
    expect(ev.state).toBe('CREATED'); // dispatch worker not built yet; state is persisted, not faked
    expect(new Set(ev.recipients.map((r) => r.userId))).toEqual(expected);
    expect(await recipientsOf(criticalId, 'EMERGENCY_ALERT')).toEqual(expected);

    const n = await prisma.notification.findFirstOrThrow({ where: { incidentId: criticalId, type: 'EMERGENCY_ALERT' } });
    expect(n.title).toBe('CRITICAL ALERT');
    expect(n.data).toMatchObject({ categoryLabel: 'Gas Leak', building: 'Building A — Main Assembly', floor: 'Floor 2 — Upper Production', department: 'Production', zone: 'Zone 04 — Gas Manifold' });
    expect((n.data as any).incidentRef).toMatch(/^INC-/); expect((n.data as any).instructions).toBeTruthy(); expect((n.data as any).occurredAt).toBeTruthy();

    expect(await prisma.outboxEvent.count({ where: { type: 'emergency.dispatch' } })).toBe(1);
    expect(await prisma.incidentHistory.count({ where: { incidentId: criticalId, newStatus: 'SUBMITTED' } })).toBe(1);
    expect(await prisma.auditLog.count({ where: { entityId: criticalId, action: 'incident.created' } })).toBe(1);
  });

  it('TEST D: users assigned only to other buildings receive nothing', async () => {
    const outsiders = await Promise.all(['Ines Duarte', 'David Morales', 'S. Patel'].map(emailOf));
    const all = await prisma.notification.findMany({ where: { incidentId: criticalId } });
    for (const id of outsiders) expect(all.some((n) => n.userId === id)).toBe(false);
    expect(await prisma.emergencyRecipient.count({ where: { emergencyEventId: emergencyId, userId: { in: outsiders } } })).toBe(0);
  });

  it('excludes deactivated users from a later broadcast and records device-less recipients explicitly', async () => {
    await prisma.user.update({ where: { id: await emailOf('Lena Fischer') }, data: { isActive: false } });
    const marcus = await emailOf('Marcus Vance');
    await prisma.deviceToken.create({ data: { userId: marcus, token: 'ExponentPushToken[test-marcus-1]', platform: 'android' } });
    const t = await tokenFor(app, 'EMP-4092');
    const res = await report(t, { category: 'FIRE_SMOKE', severity: 'CRITICAL', ...(await loc('SZ-BA-F2-PRO-Z02')) }).expect(201);
    const r = await recipientsOf(res.body.id, 'EMERGENCY_ALERT');
    expect(r.has(await emailOf('Lena Fischer'))).toBe(false);
    expect(r.has(marcus)).toBe(true);
    const d = await prisma.notificationDelivery.findMany({ where: { notification: { incidentId: res.body.id, type: 'EMERGENCY_ALERT' } }, include: { notification: true } });
    expect(d.find((x) => x.notification.userId === marcus)!.status).toBe('PENDING');
    expect(d.filter((x) => x.status === 'NO_DEVICE').length).toBe(d.length - 1);
  });

  it('is idempotent: retrying the same submission creates exactly one incident', async () => {
    const t = await tokenFor(app, 'EMP-4093').catch(() => tokenFor(app, 'EMP-4094'));
    const key = randomUUID(); const body = { category: 'NEAR_MISS', severity: 'LOW', description: 'Forklift near miss', ...(await loc('SZ-BA-F2-PRO-Z01')) };
    const a = await report(t, body, key); const b = await report(t, body, key);
    expect(a.status).toBe(201); expect(b.status).toBe(200); expect(b.body.id).toBe(a.body.id);
    expect(await prisma.incident.count({ where: { idempotencyKey: key } })).toBe(1);
    const concurrent = await Promise.all([1, 2, 3].map(() => report(t, body, 'concurrent-key-1')));
    expect(new Set(concurrent.map((c) => c.body.id)).size).toBe(1);
  });

  it('validates input and location on the server', async () => {
    const t = await tokenFor(app, 'EMP-4092');
    const good = await loc('SZ-BA-F2-PRO-Z01');
    await api().post('/api/v1/incidents').set(auth(t)).send({ category: 'OTHER', severity: 'LOW', description: 'x', ...good }).expect(400); // no Idempotency-Key
    await report(t, { category: 'OTHER', severity: 'LOW', ...good }).expect(400);                    // description required unless CRITICAL
    await report(t, { category: 'OTHER', severity: 'EXTREME', description: 'x', ...good }).expect(400);
    const other = await loc('SZ-BA-F1-LOG-Z01');                                                      // zone in a different floor/department
    await report(t, { category: 'OTHER', severity: 'LOW', description: 'x', ...good, floorId: other.floorId }).expect(400);
    await report(t, { category: 'OTHER', severity: 'LOW', description: 'x', ...good, buildingId: (await loc('SZ-BB-F1-STO-Z01')).buildingId }).expect(400);
    await report(t, { category: 'OTHER', severity: 'LOW', description: 'x', ...(await loc('SZ-BB-F1-STO-Z01')) }).expect(403);  // valid location, but not the worker's building
  });

  it('TEST G: another organization cannot read, list or act on the incident', async () => {
    const role = await prisma.role.findFirstOrThrow({ where: { key: 'ADMIN' } });
    const org2 = await prisma.organization.create({ data: { name: 'Rival', slug: 'rival' } });
    await prisma.user.create({ data: { organizationId: org2.id, roleId: role.id, employeeCode: 'R1', email: 'r1@rival.example', fullName: 'Rival Admin', passwordHash: await hash(PASSWORD), allBuildings: true } });
    const t = await tokenFor(app, 'r1@rival.example');
    await api().get(`/api/v1/incidents/${criticalId}`).set(auth(t)).expect(404);
    await api().post(`/api/v1/incidents/${criticalId}/acknowledge`).set(auth(t)).expect(404);
    await api().post(`/api/v1/incidents/${criticalId}/notes`).set(auth(t)).send({ body: 'x' }).expect(404);
    expect((await api().get('/api/v1/incidents').set(auth(t)).expect(200)).body.total).toBe(0);
    await report(t, { category: 'OTHER', severity: 'LOW', description: 'x', ...(await loc('SZ-BA-F2-PRO-Z01')) }).expect(400); // foreign zone
  });

  it('read scoping: workers see only their own; supervisors only their buildings', async () => {
    const lena = await tokenFor(app, 'EMP-4094'); // Tomas, building A, did not report the critical one
    await api().get(`/api/v1/incidents/${criticalId}`).set(auth(lena)).expect(404);
    await api().get('/api/v1/incidents').set(auth(lena)).expect(403);
    const marcus = await tokenFor(app, 'EMP-4092');
    await api().get(`/api/v1/incidents/${criticalId}`).set(auth(marcus)).expect(200);
    expect((await api().get('/api/v1/incidents/mine').set(auth(marcus)).expect(200)).body.items.every((i: any) => i.reporter.employeeCode === 'EMP-4092')).toBe(true);
    const priya = await tokenFor(app, 'EMP-2181'); // supervisor, building A
    await api().get(`/api/v1/incidents/${criticalId}`).set(auth(priya)).expect(200);
    const david = await tokenFor(app, 'EMP-2180'); // supervisor, building B
    await api().get(`/api/v1/incidents/${criticalId}`).set(auth(david)).expect(404);
    const list = await api().get('/api/v1/incidents').set(auth(david)).expect(200);
    expect(list.body.total).toBe(0);
  });

  it('workflow: permissions, valid transitions, history, and resolving does NOT end the emergency', async () => {
    const marcus = await tokenFor(app, 'EMP-4092');
    const priya = await tokenFor(app, 'EMP-2181'); const elena = await tokenFor(app, 'EMP-1024');
    await api().post(`/api/v1/incidents/${criticalId}/acknowledge`).set(auth(marcus)).expect(403);   // worker
    await api().post(`/api/v1/incidents/${criticalId}/acknowledge`).set(auth(priya)).expect(201);    // supervisor in building
    await api().post(`/api/v1/incidents/${criticalId}/acknowledge`).set(auth(elena)).expect(409);    // already acknowledged
    await api().post(`/api/v1/incidents/${criticalId}/status`).set(auth(priya)).send({ status: 'UNDER_INVESTIGATION' }).expect(403); // supervisor can't change status
    await api().post(`/api/v1/incidents/${criticalId}/status`).set(auth(elena)).send({ status: 'SUBMITTED' }).expect(409);
    await api().post(`/api/v1/incidents/${criticalId}/status`).set(auth(elena)).send({ status: 'RESOLVED' }).expect(400); // needs resolution details
    const team = await prisma.responseTeam.findFirstOrThrow({ where: { name: 'Hazmat Response' } });
    await api().post(`/api/v1/incidents/${criticalId}/assign`).set(auth(elena)).send({ teamId: team.id }).expect(201);
    await api().post(`/api/v1/incidents/${criticalId}/notes`).set(auth(elena)).send({ body: 'Valve V-14 isolated', isCorrectiveAction: true }).expect(201);
    await api().post(`/api/v1/incidents/${criticalId}/status`).set(auth(elena)).send({ status: 'ACTION_IN_PROGRESS', comment: 'Repair started' }).expect(201);
    const done = await api().post(`/api/v1/incidents/${criticalId}/status`).set(auth(elena)).send({ status: 'RESOLVED', resolutionDetails: 'Valve replaced, area tested clear' }).expect(201);
    expect(done.body.status).toBe('RESOLVED');
    expect(done.body.history.map((h: any) => `${h.previousStatus}>${h.newStatus}`)).toEqual(['null>SUBMITTED', 'SUBMITTED>ACKNOWLEDGED', 'ACKNOWLEDGED>ACTION_IN_PROGRESS', 'ACTION_IN_PROGRESS>RESOLVED']);
    expect(done.body.teams[0].name).toBe('Hazmat Response');
    expect(done.body.history.every((h: any) => h.changedByName && h.changedByName !== 'Unknown')).toBe(true);
    expect(done.body.history[0].changedByName).toBe('Marcus Vance');
    expect(done.body.notes[0].authorName).toBe('Elena Rostova');
    const teams = await api().get('/api/v1/incidents/teams').set(auth(elena)).expect(200);
    expect(teams.body.map((t: any) => t.name)).toEqual(['Electrical Crew', 'Hazmat Response', 'Maint. Team A', 'Maint. Team B']);
    await api().get('/api/v1/incidents/teams').set(auth(marcus)).expect(403);
    await api().get('/api/v1/incidents/teams').set(auth(priya)).expect(403);
    await api().post(`/api/v1/incidents/${criticalId}/status`).set(auth(elena)).send({ status: 'ACTION_IN_PROGRESS' }).expect(409); // terminal

    const ev = await prisma.emergencyEvent.findUniqueOrThrow({ where: { id: emergencyId } });
    expect(ev.state).not.toBe('RESOLVED');
    expect(ev.resolvedAt).toBeNull();
    // reporter was told about status changes
    expect(await prisma.notification.count({ where: { userId: await emailOf('Marcus Vance'), type: 'INCIDENT_STATUS', incidentId: criticalId } })).toBeGreaterThanOrEqual(3);
  });
});
