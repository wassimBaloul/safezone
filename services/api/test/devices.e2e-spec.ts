import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { OutboxWorker } from '../src/push/outbox.worker';
import { PUSH_PROVIDER } from '../src/push/push.provider';
import { seedDemo } from '../src/seed/demo';
import { bootApp, createTestDatabase, FakePush, PASSWORD, tokenFor } from './helpers';

describe('Push device registration and the self-test notification', () => {
  let app: INestApplication; let prisma: PrismaService; let worker: OutboxWorker; let push: FakePush;
  const api = () => request(app.getHttpServer()); const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  beforeAll(async () => { app = await bootApp(await createTestDatabase('safezone_test_devices')); prisma = app.get(PrismaService); worker = app.get(OutboxWorker); push = app.get(PUSH_PROVIDER); await seedDemo(prisma, PASSWORD); });
  afterAll(async () => { await app.close(); });

  it('rejects anything that is not an Expo push token', async () => {
    const t = await tokenFor(app, 'EMP-4092');
    for (const token of ['abc', 'fcm:APA91bH...', 'ExponentPushToken[]', 'ExponentPushToken[has space]', 'x'.repeat(400)]) await api().post('/api/v1/devices').set(auth(t)).send({ token, platform: 'android' }).expect(400);
    await api().post('/api/v1/devices').set(auth(t)).send({ token: 'ExponentPushToken[ok-1]', platform: 'web' }).expect(400);
    await api().post('/api/v1/devices').send({ token: 'ExponentPushToken[ok-1]', platform: 'ios' }).expect(401);
    expect(await prisma.deviceToken.count()).toBe(0);
  });

  it('a token follows the signed-in user on a shared phone, and sign-out revokes it', async () => {
    const marcus = await tokenFor(app, 'EMP-4092'); const lena = await tokenFor(app, 'EMP-4093');
    await api().post('/api/v1/devices').set(auth(marcus)).send({ token: 'ExponentPushToken[shared-phone]', platform: 'android' }).expect(204);
    await api().post('/api/v1/devices').set(auth(lena)).send({ token: 'ExponentPushToken[shared-phone]', platform: 'android' }).expect(204);
    const row = await prisma.deviceToken.findUniqueOrThrow({ where: { token: 'ExponentPushToken[shared-phone]' } });
    expect(row.userId).toBe((await prisma.user.findFirstOrThrow({ where: { employeeCode: 'EMP-4093' } })).id);
    await api().delete('/api/v1/devices').set(auth(marcus)).send({ token: 'ExponentPushToken[shared-phone]' }).expect(204);   // not his token any more: no effect
    expect((await prisma.deviceToken.findUniqueOrThrow({ where: { token: row.token } })).revokedAt).toBeNull();
    await api().delete('/api/v1/devices').set(auth(lena)).send({ token: row.token }).expect(204);
    expect((await prisma.deviceToken.findUniqueOrThrow({ where: { token: row.token } })).revokedAt).not.toBeNull();
  });

  it('test notification: with no device it says so and sends nothing', async () => {
    const r = await api().post('/api/v1/devices/test').set(auth(await tokenFor(app, 'EMP-2181'))).expect(202);
    expect(r.body).toMatchObject({ queued: false, devices: 0 });
    expect(await prisma.notification.count({ where: { title: 'SafeZone test notification' } })).toBe(0);
  });

  it('test notification: goes through the real pipeline to the caller\'s device only', async () => {
    const marcus = await tokenFor(app, 'EMP-4092');
    await api().post('/api/v1/devices').set(auth(marcus)).send({ token: 'ExponentPushToken[marcus-phone]', platform: 'android' }).expect(204);
    await api().post('/api/v1/devices').set(auth(await tokenFor(app, 'EMP-4094'))).send({ token: 'ExponentPushToken[tomas-phone]', platform: 'ios' }).expect(204);
    const r = await api().post('/api/v1/devices/test').set(auth(marcus)).expect(202);
    expect(r.body).toMatchObject({ queued: true, devices: 1 });
    await worker.runOnce();
    expect(push.sent).toHaveLength(1);
    expect(push.sent[0]).toMatchObject({ to: 'ExponentPushToken[marcus-phone]', title: 'SafeZone test notification', emergency: false });
    const d = await prisma.notificationDelivery.findFirstOrThrow({ where: { notification: { title: 'SafeZone test notification' } } });
    expect(d.status).toBe('SENT');
  });
});
