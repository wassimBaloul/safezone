import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { OutboxWorker } from '../src/push/outbox.worker';
import { PUSH_PROVIDER } from '../src/push/push.provider';
import { seedDemo } from '../src/seed/demo';
import { bootApp, createTestDatabase, FakePush, hash, PASSWORD, tokenFor } from './helpers';

describe('Emergency lifecycle: dispatch, retry, acknowledge, update, all-clear', () => {
  let app: INestApplication; let prisma: PrismaService; let worker: OutboxWorker; let push: FakePush;
  const api = () => request(app.getHttpServer());
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const uid = async (name: string) => (await prisma.user.findFirstOrThrow({ where: { fullName: name } })).id;
  const TOK = (n: string) => `ExponentPushToken[${n}]`;
  const registered: Record<string, string> = {};

  async function registerDevice(emp: string, name: string) {
    const t = await tokenFor(app, emp);
    await api().post('/api/v1/devices').set(auth(t)).send({ token: TOK(name), platform: 'android' }).expect(204);
    registered[name] = TOK(name);
  }
  async function zone(code: string) {
    const z = await prisma.zone.findFirstOrThrow({ where: { code } });
    return { buildingId: z.buildingId, floorId: z.floorId, departmentId: z.departmentId, zoneId: z.id };
  }
  const makeCritical = async () => {
    const t = await tokenFor(app, 'EMP-4092');
    const res = await api().post('/api/v1/incidents').set(auth(t)).set('Idempotency-Key', randomUUID())
      .send({ category: 'GAS_LEAK', severity: 'CRITICAL', ...(await zone('SZ-BA-F2-PRO-Z04')) }).expect(201);
    return { incidentId: res.body.id as string, emergencyId: res.body.emergency.id as string };
  };

  beforeAll(async () => {
    app = await bootApp(await createTestDatabase('safezone_test_emergency'));
    prisma = app.get(PrismaService); worker = app.get(OutboxWorker); push = app.get(PUSH_PROVIDER);
    await seedDemo(prisma, PASSWORD);
    await registerDevice('EMP-4092', 'marcus'); await registerDevice('EMP-4093', 'lena');
    await registerDevice('EMP-3102', 'ines');   // Building B only
  });
  afterAll(async () => { await app.close(); });

  let em: { incidentId: string; emergencyId: string };

  it('dispatch: pushes go ONLY to registered devices of Building A recipients, on the emergency channel', async () => {
    em = await makeCritical();
    expect((await prisma.emergencyEvent.findUniqueOrThrow({ where: { id: em.emergencyId } })).state).toBe('CREATED');
    push.failTokens.add(registered.lena); // Lena's push will fail on the first attempt
    await worker.runOnce();

    const ev = await prisma.emergencyEvent.findUniqueOrThrow({ where: { id: em.emergencyId } });
    expect(ev.state).toBe('ACTIVE');
    const tos = push.sent.map((m) => m.to);
    expect(tos).toContain(registered.marcus);
    expect(tos).not.toContain(registered.ines);            // Building B user: never targeted
    const m = push.sent.find((x) => x.to === registered.marcus)!;
    expect(m.emergency).toBe(true); expect(m.title).toBe('CRITICAL ALERT');
    expect(m.data).toMatchObject({ categoryLabel: 'Gas Leak', zone: 'Zone 04 — Gas Manifold', type: 'EMERGENCY_ALERT' });
    expect(await prisma.outboxEvent.count({ where: { status: 'DONE', type: 'emergency.dispatch' } })).toBe(1);
  });

  it('retry: a failed push is recorded, rescheduled with backoff, and succeeds later', async () => {
    const lena = await uid('Lena Fischer');
    let d = await prisma.notificationDelivery.findFirstOrThrow({ where: { notification: { userId: lena, emergencyEventId: em.emergencyId, type: 'EMERGENCY_ALERT' } } });
    expect(d.status).toBe('FAILED'); expect(d.attempts).toBe(1); expect(d.lastError).toMatch(/unavailable/); expect(d.nextAttemptAt!.getTime()).toBeGreaterThan(Date.now());
    const before = push.sent.length;
    await worker.runOnce();                                    // not due yet -> must not resend
    expect(push.sent.length).toBe(before);

    push.failTokens.delete(registered.lena);
    await prisma.notificationDelivery.update({ where: { id: d.id }, data: { nextAttemptAt: new Date(Date.now() - 1000) } });
    await worker.runOnce();
    d = await prisma.notificationDelivery.findUniqueOrThrow({ where: { id: d.id } });
    expect(d.status).toBe('SENT'); expect(d.attempts).toBe(2);
    expect(push.sent.filter((x) => x.to === registered.lena && x.data.type === 'EMERGENCY_ALERT')).toHaveLength(1);
  });

  it('gives up on dead tokens, revokes them, and never reports an unreachable person as alerted', async () => {
    push.permanentTokens.add(registered.marcus);
    const e2 = await makeCritical();
    await worker.runOnce();
    const marcusDel = await prisma.notificationDelivery.findFirstOrThrow({ where: { notification: { emergencyEventId: e2.emergencyId, userId: await uid('Marcus Vance'), type: 'EMERGENCY_ALERT' } } });
    expect(marcusDel.status).toBe('FAILED'); expect(marcusDel.nextAttemptAt).toBeNull();
    expect((await prisma.deviceToken.findUniqueOrThrow({ where: { token: registered.marcus } })).revokedAt).not.toBeNull();
    const elena = await tokenFor(app, 'EMP-1024');
    const r = await api().get(`/api/v1/emergencies/${e2.emergencyId}`).set(auth(elena)).expect(200);
    const me = r.body.tracking.people.find((p: any) => p.fullName === 'Marcus Vance');
    expect(me.delivery).toBe('FAILED'); expect(me.acknowledgedAt).toBeNull();
    // restore Marcus' device for the remaining tests
    push.permanentTokens.delete(registered.marcus);
    await api().post('/api/v1/devices').set(auth(await tokenFor(app, 'EMP-4092'))).send({ token: registered.marcus, platform: 'android' }).expect(204);
  });

  it('two workers running at once never double-send', async () => {
    const e3 = await makeCritical();
    const before = push.sent.length;
    await Promise.all([worker.runOnce(), worker.runOnce()]);
    const alertMsgs = push.sent.slice(before).filter((m) => m.data.emergencyEventId === e3.emergencyId);
    expect(new Set(alertMsgs.map((m) => m.to)).size).toBe(alertMsgs.length);
  });

  it('receipts: SENT becomes DELIVERED only when the provider confirms', async () => {
    const d = await prisma.notificationDelivery.findFirstOrThrow({ where: { status: 'SENT', notification: { emergencyEventId: em.emergencyId, userId: await uid('Lena Fischer') } } });
    await prisma.notificationDelivery.update({ where: { id: d.id }, data: { sentAt: new Date(Date.now() - 120_000) } });
    await worker.checkReceipts();
    expect((await prisma.notificationDelivery.findUniqueOrThrow({ where: { id: d.id } })).status).toBe('SENT'); // no receipt yet
    push.receipts.set(d.providerTicketId!, { status: 'ok' });
    await worker.checkReceipts();
    expect((await prisma.notificationDelivery.findUniqueOrThrow({ where: { id: d.id } })).status).toBe('DELIVERED');
  });

  it('recovery: active emergencies are returned from the database for targeted users only', async () => {
    const tomas = await tokenFor(app, 'EMP-4094');
    const a = await api().get('/api/v1/emergencies/active').set(auth(tomas)).expect(200);
    expect(a.body.find((e: any) => e.id === em.emergencyId)).toMatchObject({ state: 'ACTIVE', acknowledgedByMe: false, location: { building: 'Building A — Main Assembly' }, incident: { categoryLabel: 'Gas Leak' } });
    const ines = await tokenFor(app, 'EMP-3102');
    expect((await api().get('/api/v1/emergencies/active').set(auth(ines)).expect(200)).body).toEqual([]);
    await api().get(`/api/v1/emergencies/${em.emergencyId}`).set(auth(ines)).expect(404);
    const davidB = await tokenFor(app, 'EMP-2180'); // supervisor of B must not supervise A's emergency
    expect((await api().get('/api/v1/emergencies/active').set(auth(davidB)).expect(200)).body).toEqual([]);
    await api().get(`/api/v1/emergencies/${em.emergencyId}`).set(auth(davidB)).expect(404);
  });

  it('TEST E: acknowledgment is persisted, idempotent, and visible to authorized managers only', async () => {
    const marcus = await tokenFor(app, 'EMP-4092');
    const a1 = await api().post(`/api/v1/emergencies/${em.emergencyId}/ack`).set(auth(marcus)).expect(200);
    expect(a1.body.acknowledgedByMe).toBe(true); expect(a1.body.state).toBe('ACKNOWLEDGED_BY_USERS');
    expect(new Date(a1.body.acknowledgedAt).getTime()).toBeGreaterThan(Date.now() - 60_000);
    expect(a1.body.targetedCount).toBe(6);                          // a headcount is fine; the roster is not
    expect(a1.body.tracking).toBeUndefined();                       // workers never see the roster
    const first = await prisma.emergencyAcknowledgment.findFirstOrThrow({ where: { emergencyEventId: em.emergencyId, userId: await uid('Marcus Vance') } });
    await new Promise((r) => setTimeout(r, 15));
    await api().post(`/api/v1/emergencies/${em.emergencyId}/ack`).set(auth(marcus)).expect(200);
    const rows = await prisma.emergencyAcknowledgment.findMany({ where: { emergencyEventId: em.emergencyId, userId: first.userId } });
    expect(rows).toHaveLength(1); expect(rows[0].acknowledgedAt.getTime()).toBe(first.acknowledgedAt.getTime());

    await api().post(`/api/v1/emergencies/${em.emergencyId}/ack`).set(auth(await tokenFor(app, 'EMP-3102'))).expect(404); // Building B user
    const elena = await tokenFor(app, 'EMP-1024');
    const v = await api().get(`/api/v1/emergencies/${em.emergencyId}`).set(auth(elena)).expect(200);
    expect(v.body.tracking.targeted).toBe(6); expect(v.body.tracking.acknowledged).toBe(1);
    expect(v.body.tracking.people.find((p: any) => p.fullName === 'Marcus Vance').acknowledgedAt).toBeTruthy();
    expect(v.body.tracking.people.find((p: any) => p.fullName === 'Tomas Novak').delivery).toBe('NO_DEVICE');
  });

  it('instruction updates bump the version and notify every recipient', async () => {
    await api().post(`/api/v1/emergencies/${em.emergencyId}/instructions`).set(auth(await tokenFor(app, 'EMP-4092'))).send({ instructions: 'x' }).expect(403);
    const elena = await tokenFor(app, 'EMP-1024');
    const r = await api().post(`/api/v1/emergencies/${em.emergencyId}/instructions`).set(auth(elena)).send({ instructions: 'Evacuate via the north stairwell. Do not use elevators.' }).expect(200);
    expect(r.body.state).toBe('UPDATED'); expect(r.body.version).toBe(2);
    expect(await prisma.notification.count({ where: { emergencyEventId: em.emergencyId, type: 'EMERGENCY_UPDATE' } })).toBe(6);
    const before = push.sent.length;
    await worker.runOnce();
    expect(push.sent.slice(before).filter((m) => m.data.type === 'EMERGENCY_UPDATE').map((m) => m.to).sort()).toEqual([registered.lena, registered.marcus].sort());
  });

  it('TEST F: resolving the incident does NOT end the emergency; only an authorized all-clear does', async () => {
    const elena = await tokenFor(app, 'EMP-1024');
    await api().post(`/api/v1/incidents/${em.incidentId}/status`).set(auth(elena)).send({ status: 'ACKNOWLEDGED' }).expect(201);
    await api().post(`/api/v1/incidents/${em.incidentId}/status`).set(auth(elena)).send({ status: 'RESOLVED', resolutionDetails: 'Leak fixed' }).expect(201);
    expect((await prisma.emergencyEvent.findUniqueOrThrow({ where: { id: em.emergencyId } })).state).toBe('UPDATED');
    expect((await api().get('/api/v1/emergencies/active').set(auth(await tokenFor(app, 'EMP-4093'))).expect(200)).body.some((e: any) => e.id === em.emergencyId)).toBe(true);

    await api().post(`/api/v1/emergencies/${em.emergencyId}/all-clear`).set(auth(await tokenFor(app, 'EMP-4092'))).send({}).expect(403);   // worker
    await api().post(`/api/v1/emergencies/${em.emergencyId}/all-clear`).set(auth(await tokenFor(app, 'EMP-2181'))).send({}).expect(403);   // supervisor lacks all_clear
    const done = await api().post(`/api/v1/emergencies/${em.emergencyId}/all-clear`).set(auth(elena)).send({ message: 'Gas isolated and area tested safe.' }).expect(200);
    expect(done.body.state).toBe('RESOLVED'); expect(done.body.allClearMessage).toBe('Gas isolated and area tested safe.');
    const row = await prisma.emergencyEvent.findUniqueOrThrow({ where: { id: em.emergencyId } });
    expect(row.resolvedBy).toBe(await uid('Elena Rostova')); expect(row.resolvedAt).not.toBeNull();
    expect(await prisma.notification.count({ where: { emergencyEventId: em.emergencyId, type: 'EMERGENCY_ALL_CLEAR' } })).toBe(6);

    const before = push.sent.length;
    await worker.runOnce();
    const clears = push.sent.slice(before).filter((m) => m.data.type === 'EMERGENCY_ALL_CLEAR');
    expect(clears.map((m) => m.to).sort()).toEqual([registered.lena, registered.marcus].sort());
    expect(clears[0].title).toBe('ALL CLEAR');

    expect((await api().get('/api/v1/emergencies/active').set(auth(await tokenFor(app, 'EMP-4093'))).expect(200)).body.some((e: any) => e.id === em.emergencyId)).toBe(false);
    expect((await api().get('/api/v1/emergencies/recent-resolved').set(auth(await tokenFor(app, 'EMP-4092'))).expect(200)).body[0].state).toBe('RESOLVED');
    await api().post(`/api/v1/emergencies/${em.emergencyId}/all-clear`).set(auth(elena)).send({}).expect(409);                   // already cleared
    await api().post(`/api/v1/emergencies/${em.emergencyId}/ack`).set(auth(await tokenFor(app, 'EMP-4093'))).expect(409);
    await api().post(`/api/v1/emergencies/${em.emergencyId}/instructions`).set(auth(elena)).send({ instructions: 'late' }).expect(409);
  });

  it('organization isolation for emergencies', async () => {
    const role = await prisma.role.findFirstOrThrow({ where: { key: 'ADMIN' } });
    const org2 = await prisma.organization.create({ data: { name: 'Elsewhere', slug: 'elsewhere' } });
    await prisma.user.create({ data: { organizationId: org2.id, roleId: role.id, employeeCode: 'E1', email: 'e1@else.example', fullName: 'Else Admin', passwordHash: await hash(PASSWORD), allBuildings: true } });
    const t = await tokenFor(app, 'e1@else.example');
    const open = await prisma.emergencyEvent.findFirstOrThrow({ where: { state: { not: 'RESOLVED' } } });
    await api().get(`/api/v1/emergencies/${open.id}`).set(auth(t)).expect(404);
    await api().post(`/api/v1/emergencies/${open.id}/all-clear`).set(auth(t)).send({}).expect(404);
    expect((await api().get('/api/v1/emergencies/active').set(auth(t)).expect(200)).body).toEqual([]);
    expect((await prisma.emergencyEvent.findUniqueOrThrow({ where: { id: open.id } })).state).not.toBe('RESOLVED');
  });
});
