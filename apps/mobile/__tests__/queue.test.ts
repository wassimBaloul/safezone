import { resetQueueForTests, getQueue, submitReport, syncQueue, discard, ReportPayload } from '@/offline/queue';
import { mockFetch, NETWORK } from './helpers';
import { session } from '@/api/session';

jest.mock('expo-crypto', () => { let n = 0; return { randomUUID: () => `uuid-${++n}` }; });

const payload: ReportPayload = { category: 'GAS_LEAK', severity: 'CRITICAL', buildingId: 'b', floorId: 'f', departmentId: 'd', zoneId: 'z', reportedAt: '2026-01-01T00:00:00.000Z' };
const meta = { label: 'Gas Leak', breadcrumb: 'Building A • Floor 2 • Production • Zone 04' };
const created = { id: 'inc-1', reference: 'INC-2026-0001', severity: 'CRITICAL', status: 'SUBMITTED', location: { breadcrumb: meta.breadcrumb, buildingId: 'b' }, emergency: { id: 'em-1', state: 'CREATED' } };
const photo = { uri: 'file:///p1.jpg', name: 'p1.jpg', mime: 'image/jpeg', kind: 'PHOTO' as const };

beforeEach(async () => { await resetQueueForTests(); await session.setTokens({ accessToken: 'a', refreshToken: 'r' }); });

describe('Offline report queue', () => {
  it('TEST H: offline submit stays PENDING (never reported as sent) and is stored on the device', async () => {
    mockFetch({ 'POST /incidents': NETWORK });
    const { item, outcome } = await submitReport(payload, [], meta);
    expect(outcome.kind).toBe('offline');
    expect(item.incident).toBeUndefined();               // the UI uses this to decide "submitted" vs "saved on device"
    expect(getQueue()).toHaveLength(1);
    expect(getQueue()[0].state).toBe('pending');
  });

  it('syncs when the connection returns, with the SAME idempotency key, and clears the queue', async () => {
    const f1 = mockFetch({ 'POST /incidents': NETWORK });
    const { item } = await submitReport(payload, [], meta);
    const f2 = mockFetch({ 'POST /incidents': { status: 201, json: created } });
    const r = await syncQueue();
    expect(r).toMatchObject({ synced: 1, remaining: 0 });
    expect(f2.calls[0].headers['Idempotency-Key']).toBe(item.key);
    expect(f1.calls[0].headers['Idempotency-Key']).toBe(item.key);
    expect(getQueue()).toHaveLength(0);
  });

  it('a retry after the server already saved it (lost response) is safe: server replays 200 with the same incident', async () => {
    mockFetch({ 'POST /incidents': NETWORK });
    await submitReport(payload, [], meta);
    mockFetch({ 'POST /incidents': { status: 200, json: created } }); // idempotent replay
    expect((await syncQueue()).synced).toBe(1);
  });

  it('sends immediately when online and leaves nothing behind', async () => {
    mockFetch({ 'POST /incidents': { status: 201, json: created } });
    const { item, outcome } = await submitReport(payload, [], meta);
    expect(outcome.kind).toBe('sent'); expect(item.incident!.reference).toBe('INC-2026-0001');
    expect(getQueue()).toHaveLength(0);
  });

  it('a server rejection (validation / forbidden) is surfaced and NOT queued forever', async () => {
    mockFetch({ 'POST /incidents': { status: 400, json: { message: 'Invalid location' } } });
    const { outcome } = await submitReport(payload, [], meta);
    expect(outcome).toMatchObject({ kind: 'rejected' });
    expect(getQueue()).toHaveLength(0);
  });

  it('server errors (5xx) are retried later, not dropped', async () => {
    mockFetch({ 'POST /incidents': { status: 503 } });
    const { outcome } = await submitReport(payload, [], meta);
    expect(outcome.kind).toBe('offline'); expect(getQueue()).toHaveLength(1);
  });

  it('once the server confirmed the incident it counts as submitted even if an attachment must wait for the network', async () => {
    mockFetch({ 'POST /incidents': { status: 201, json: created }, 'POST /incidents/inc-1/attachments': NETWORK });
    const { item } = await submitReport(payload, [photo], meta);
    expect(item.incident!.id).toBe('inc-1');
    expect(getQueue()).toHaveLength(1); expect(getQueue()[0].attachments).toHaveLength(1);
    const f = mockFetch({ 'POST /incidents/inc-1/attachments': { status: 201, json: {} } });
    expect((await syncQueue()).remaining).toBe(0);
    expect(f.count('POST /incidents')).toBe(0);            // the incident is NOT created a second time
  });

  it('drops an attachment the server will never accept but keeps the report', async () => {
    mockFetch({ 'POST /incidents': { status: 201, json: created }, 'POST /incidents/inc-1/attachments': { status: 400, json: { message: 'Unsupported file type' } } });
    const { item } = await submitReport(payload, [photo], meta);
    expect(item.incident).toBeDefined(); expect(getQueue()).toHaveLength(0);
  });

  it('stops syncing at the first offline result and keeps order', async () => {
    mockFetch({ 'POST /incidents': NETWORK });
    await submitReport(payload, [], meta); await submitReport({ ...payload, severity: 'LOW', description: 'x' }, [], meta);
    const f = mockFetch({ 'POST /incidents': NETWORK });
    const r = await syncQueue();
    expect(r.remaining).toBe(2); expect(f.count('POST /incidents')).toBe(1);
  });

  it('lets the user discard a rejected report', async () => {
    mockFetch({ 'POST /incidents': NETWORK });
    const { item } = await submitReport(payload, [], meta);
    await discard(item.key); expect(getQueue()).toHaveLength(0);
  });
});
