import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { io, Socket } from 'socket.io-client';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { seedDemo } from '../src/seed/demo';
import { bootApp, createTestDatabase, PASSWORD, tokenFor } from './helpers';

jest.setTimeout(40000);

describe('Realtime (Socket.IO): authentication, room scoping, minimal payloads', () => {
  let app: INestApplication; let prisma: PrismaService; let url: string;
  const sockets: Socket[] = [];
  const api = () => request(app.getHttpServer());
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  type Rec = Socket & { got: { event: string; payload: any }[] };
  async function connect(emp: string): Promise<Rec> {
    const token = await tokenFor(app, emp);
    return open(token);
  }
  async function open(token: string | undefined): Promise<Rec> {
    const s = io(`${url}/realtime`, { auth: token === undefined ? {} : { token }, transports: ['websocket'], reconnection: false, forceNew: true }) as Rec;
    s.got = [];
    s.onAny((event, payload) => s.got.push({ event, payload }));
    sockets.push(s);
    await new Promise<void>((res) => { s.on('ready', () => res()); s.on('unauthorized', () => res()); s.on('connect_error', () => res()); });
    return s;
  }
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  async function eventually(s: Rec, event: string, ms = 3000) {
    const end = Date.now() + ms;
    while (Date.now() < end) { const hit = s.got.find((g) => g.event === event); if (hit) return hit.payload; await wait(25); }
    throw new Error(`socket never received ${event}; got ${JSON.stringify(s.got.map((g) => g.event))}`);
  }
  const has = (s: Rec, event: string) => s.got.some((g) => g.event === event);
  async function zone(code: string) {
    const z = await prisma.zone.findFirstOrThrow({ where: { code } });
    return { buildingId: z.buildingId, floorId: z.floorId, departmentId: z.departmentId, zoneId: z.id };
  }

  beforeAll(async () => {
    app = await bootApp(await createTestDatabase('safezone_test_realtime'));
    await app.listen(0);
    url = `http://127.0.0.1:${(app.getHttpServer().address() as any).port}`;
    prisma = app.get(PrismaService);
    await seedDemo(prisma, PASSWORD);
  });
  afterAll(async () => { sockets.forEach((s) => s.close()); await app.close(); });

  it('refuses connections without a valid token', async () => {
    const none = await open(undefined);
    expect(none.connected).toBe(false);
    const jwt = require('jsonwebtoken');
    const forged = await open(jwt.sign({ sub: (await prisma.user.findFirstOrThrow()).id }, 'wrong-secret-wrong-secret-wrong-secret-xx'));
    expect(forged.connected).toBe(false);
    const ok = await connect('EMP-4092');
    expect(ok.connected).toBe(true); expect(has(ok, 'ready')).toBe(true);
  });

  it('a client cannot join rooms by asking', async () => {
    const outsider = await connect('EMP-3102'); // Building B
    outsider.emit('join', { room: 'emergency:bld:anything' }); outsider.emit('subscribe', 'incidents:org:x');
    await wait(200);
    expect(outsider.connected).toBe(true);
    expect(outsider.got.map((g) => g.event)).toEqual(['ready']);
  });

  it('CRITICAL incident: emergency.created reaches Building A recipients and supervisors only, with no private fields', async () => {
    const marcus = await connect('EMP-4092'); const lena = await connect('EMP-4093');
    const priya = await connect('EMP-2181');   // supervisor A
    const elena = await connect('EMP-1024');   // safety manager, all buildings
    const ines = await connect('EMP-3102');    // worker B
    const david = await connect('EMP-2180');   // supervisor B
    const patel = await connect('EMP-3101');   // worker C

    const t = await tokenFor(app, 'EMP-4092');
    const res = await api().post('/api/v1/incidents').set(auth(t)).set('Idempotency-Key', randomUUID())
      .send({ category: 'GAS_LEAK', severity: 'CRITICAL', description: 'SECRET-DETAIL-do-not-broadcast', ...(await zone('SZ-BA-F2-PRO-Z04')) }).expect(201);

    for (const s of [marcus, lena, priya, elena]) {
      const p = await eventually(s, 'emergency.created');
      expect(p).toMatchObject({ emergencyId: res.body.emergency.id, buildingId: res.body.location.buildingId, categoryLabel: 'Gas Leak' });
    }
    await wait(300);
    for (const s of [ines, david, patel]) { expect(has(s, 'emergency.created')).toBe(false); expect(has(s, 'incident.created')).toBe(false); }
    // nobody ever receives the free-text description over the socket
    for (const s of [marcus, lena, priya, elena]) expect(JSON.stringify(s.got)).not.toContain('SECRET-DETAIL');

    // managers get the incident signal; a plain worker (Lena) does not
    expect(await eventually(elena, 'incident.created')).toMatchObject({ incidentId: res.body.id, severity: 'CRITICAL' });
    expect(await eventually(priya, 'incident.created')).toMatchObject({ incidentId: res.body.id });
    expect(has(lena, 'incident.created')).toBe(false);
    // everyone targeted is told there is a new notification to fetch
    expect(has(lena, 'notification.new')).toBe(true);
    expect(has(ines, 'notification.new')).toBe(false);
  });

  it('acknowledgment, instruction update and all-clear are published to the right audience', async () => {
    const em = (await prisma.emergencyEvent.findFirstOrThrow({ where: { state: { not: 'RESOLVED' } } }));
    const elena = await connect('EMP-1024'); const lena = await connect('EMP-4093'); const ines = await connect('EMP-3102');
    await api().post(`/api/v1/emergencies/${em.id}/ack`).set(auth(await tokenFor(app, 'EMP-4093'))).expect(200);
    expect(await eventually(elena, 'emergency.acknowledged')).toMatchObject({ emergencyId: em.id });
    expect(has(lena, 'emergency.acknowledged')).toBe(false);                   // workers do not see who acknowledged

    await api().post(`/api/v1/emergencies/${em.id}/instructions`).set(auth(await tokenFor(app, 'EMP-1024'))).send({ instructions: 'Use the north stairs.' }).expect(200);
    expect(await eventually(lena, 'emergency.updated')).toMatchObject({ emergencyId: em.id, instructions: 'Use the north stairs.' });

    await api().post(`/api/v1/emergencies/${em.id}/all-clear`).set(auth(await tokenFor(app, 'EMP-1024'))).send({}).expect(200);
    expect(await eventually(lena, 'emergency.resolved')).toMatchObject({ emergencyId: em.id });
    await wait(200);
    expect(ines.got.map((g) => g.event)).toEqual(['ready']);
  });

  it('organization isolation: another organization hears nothing', async () => {
    const role = await prisma.role.findFirstOrThrow({ where: { key: 'ADMIN' } });
    const org2 = await prisma.organization.create({ data: { name: 'Far', slug: 'far' } });
    const argon = await import('argon2');
    await prisma.user.create({ data: { organizationId: org2.id, roleId: role.id, employeeCode: 'F1', email: 'f1@far.example', fullName: 'Far Admin', passwordHash: await argon.hash(PASSWORD, { type: argon.argon2id }), allBuildings: true } });
    const far = await open(await tokenFor(app, 'f1@far.example'));
    expect(far.connected).toBe(true);
    await api().post('/api/v1/incidents').set(auth(await tokenFor(app, 'EMP-4092'))).set('Idempotency-Key', randomUUID())
      .send({ category: 'ELECTRICAL', severity: 'HIGH', description: 'Panel sparking', ...(await zone('SZ-BA-F2-PRO-Z03')) }).expect(201);
    await wait(400);
    expect(far.got.map((g) => g.event)).toEqual(['ready']);
  });

  it('deactivating a user disconnects their live socket', async () => {
    const tomas = await connect('EMP-4094');
    expect(tomas.connected).toBe(true);
    const owner = await tokenFor(app, 'owner@plantnorth.com');
    const id = (await prisma.user.findFirstOrThrow({ where: { employeeCode: 'EMP-4094' } })).id;
    await api().patch(`/api/v1/users/${id}/active`).set(auth(owner)).send({ isActive: false }).expect(200);
    await wait(300);
    expect(tomas.connected).toBe(false);
    expect((await open(await tokenFor(app, 'EMP-4093'))).connected).toBe(true); // others unaffected
  });
});
