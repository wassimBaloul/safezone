import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { seedDemo } from '../src/seed/demo';
import { bootApp, createTestDatabase, hash, PASSWORD, tokenFor } from './helpers';

const jpeg = (n = 2048) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]), Buffer.from('JFIF\0'), Buffer.alloc(n, 7)]);
const png = () => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
const mp4 = () => Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypmp42'), Buffer.alloc(64, 2)]);

describe('Attachments: validation, private storage and authorized access', () => {
  let app: INestApplication; let prisma: PrismaService; const dir = join(tmpdir(), `safezone-att-${randomUUID()}`);
  const api = () => request(app.getHttpServer());
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  let incidentId: string; let marcus: string;

  beforeAll(async () => {
    process.env.STORAGE_LOCAL_DIR = dir;
    app = await bootApp(await createTestDatabase('safezone_test_attachments'));
    prisma = app.get(PrismaService);
    await seedDemo(prisma, PASSWORD);
    marcus = await tokenFor(app, 'EMP-4092');
    const z = await prisma.zone.findFirstOrThrow({ where: { code: 'SZ-BA-F2-PRO-Z02' } });
    const r = await api().post('/api/v1/incidents').set(auth(marcus)).set('Idempotency-Key', randomUUID())
      .send({ category: 'MACHINE_MALFUNCTION', severity: 'LOW', description: 'Jam', buildingId: z.buildingId, floorId: z.floorId, departmentId: z.departmentId, zoneId: z.id }).expect(201);
    incidentId = r.body.id;
  });
  afterAll(async () => { await app.close(); await fs.rm(dir, { recursive: true, force: true }); });

  const up = (t: string, id: string, buf: Buffer, name = 'x.jpg', type = 'image/jpeg') => api().post(`/api/v1/incidents/${id}/attachments`).set(auth(t)).attach('file', buf, { filename: name, contentType: type });

  let attachmentId: string; const bytes = jpeg();
  it('stores a photo privately and never exposes the storage key', async () => {
    const r = await up(marcus, incidentId, bytes, '../../etc/passwd.jpg').expect(201);
    attachmentId = r.body.id;
    expect(r.body).toMatchObject({ kind: 'PHOTO', mimeType: 'image/jpeg', sizeBytes: bytes.length });
    expect(JSON.stringify(r.body)).not.toMatch(/storage|org\//i);
    expect(r.body.originalName).not.toContain('/');
    const row = await prisma.incidentAttachment.findUniqueOrThrow({ where: { id: attachmentId } });
    expect(row.storageKey).toMatch(/^org\/[0-9a-f-]+\/incidents\/[0-9a-f-]+\/[0-9a-f-]+\.jpg$/);
    expect(row.sha256).toHaveLength(64);
    expect((await fs.stat(join(dir, row.storageKey))).size).toBe(bytes.length);
    const detail = await api().get(`/api/v1/incidents/${incidentId}`).set(auth(marcus)).expect(200);
    expect(detail.body.attachments).toHaveLength(1);
    expect(JSON.stringify(detail.body.attachments)).not.toContain('org/');
  });

  it('accepts PNG and MP4 by content, whatever the client claims', async () => {
    expect((await up(marcus, incidentId, png(), 'a.dat', 'application/octet-stream').expect(201)).body.mimeType).toBe('image/png');
    expect((await up(marcus, incidentId, mp4(), 'clip.bin', 'text/plain').expect(201)).body).toMatchObject({ kind: 'VIDEO', mimeType: 'video/mp4' });
  });

  it('rejects disguised or dangerous files by content, even with a friendly name and type', async () => {
    await up(marcus, incidentId, Buffer.from('<html><script>alert(1)</script></html>'.padEnd(64, ' ')), 'photo.jpg', 'image/jpeg').expect(400);
    await up(marcus, incidentId, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'.padEnd(80, ' ')), 'x.png', 'image/png').expect(400);
    await up(marcus, incidentId, Buffer.from('MZ' + 'A'.repeat(200)), 'x.jpg', 'image/jpeg').expect(400);
    await up(marcus, incidentId, Buffer.from('%PDF-1.7 ' + 'A'.repeat(100)), 'x.jpg', 'image/jpeg').expect(400);
    await up(marcus, incidentId, Buffer.alloc(0)).expect(400);
    await api().post(`/api/v1/incidents/${incidentId}/attachments`).set(auth(marcus)).send({}).expect(400); // no file at all
    expect(await prisma.incidentAttachment.count({ where: { incidentId } })).toBe(3);
  });

  it('enforces size limits per type', async () => {
    await up(marcus, incidentId, jpeg(13 * 1024 * 1024)).expect(413);
  });

  it('downloads with safe headers for authorized users only', async () => {
    const ok = await api().get(`/api/v1/attachments/${attachmentId}`).set(auth(marcus)).buffer(true).expect(200);
    expect(Buffer.compare(ok.body, bytes)).toBe(0);
    expect(ok.headers['content-type']).toBe('image/jpeg');
    expect(ok.headers['x-content-type-options']).toBe('nosniff');
    expect(ok.headers['content-security-policy']).toContain("default-src 'none'");
    await api().get(`/api/v1/attachments/${attachmentId}`).expect(401);                                   // anonymous
    await api().get(`/api/v1/attachments/${attachmentId}`).set(auth(await tokenFor(app, 'EMP-4093'))).expect(404); // colleague, not reporter
    await api().get(`/api/v1/attachments/${attachmentId}`).set(auth(await tokenFor(app, 'EMP-2180'))).expect(404); // supervisor of another building
    await api().get(`/api/v1/attachments/${attachmentId}`).set(auth(await tokenFor(app, 'EMP-2181'))).expect(200); // supervisor of this building
    await api().get(`/api/v1/attachments/${attachmentId}`).set(auth(await tokenFor(app, 'EMP-1024'))).expect(200); // safety manager
  });

  it('only the reporter or a manager in scope can upload; other organizations cannot touch it', async () => {
    await up(await tokenFor(app, 'EMP-4093'), incidentId, jpeg()).expect(404);
    await up(await tokenFor(app, 'EMP-2180'), incidentId, jpeg()).expect(404); // supervisor of ANOTHER building: out of scope, existence not revealed
    const role = await prisma.role.findFirstOrThrow({ where: { key: 'ADMIN' } });
    const org2 = await prisma.organization.create({ data: { name: 'Outside', slug: 'outside' } });
    await prisma.user.create({ data: { organizationId: org2.id, roleId: role.id, employeeCode: 'O1', email: 'o1@outside.example', fullName: 'Outside', passwordHash: await hash(PASSWORD), allBuildings: true } });
    const out = await tokenFor(app, 'o1@outside.example');
    await up(out, incidentId, jpeg()).expect(404);
    await api().get(`/api/v1/attachments/${attachmentId}`).set(auth(out)).expect(404);
    expect(await prisma.incidentAttachment.count({ where: { incidentId } })).toBe(3);
  });

  it('caps attachments per incident and blocks uploads to closed incidents', async () => {
    for (let i = 0; i < 5; i++) await up(marcus, incidentId, jpeg(100 + i)).expect(201);
    await up(marcus, incidentId, jpeg()).expect(409);                  // 9th
    const elena = await tokenFor(app, 'EMP-1024');
    await api().post(`/api/v1/incidents/${incidentId}/status`).set(auth(elena)).send({ status: 'ACKNOWLEDGED' }).expect(201);
    await api().post(`/api/v1/incidents/${incidentId}/status`).set(auth(elena)).send({ status: 'REJECTED', comment: 'duplicate' }).expect(201);
    await up(marcus, incidentId, jpeg()).expect(409);
  });
});
