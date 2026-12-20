import { ExpoPushProvider } from '../src/push/push.provider';

describe('ExpoPushProvider request/response handling (fetch mocked; real Expo is not contacted)', () => {
  const realFetch = global.fetch;
  afterEach(() => { global.fetch = realFetch; });
  const mock = (json: any, ok = true, status = 200) => {
    const calls: any[] = [];
    global.fetch = (async (url: any, init: any) => { calls.push({ url, body: JSON.parse(init.body) }); return { ok, status, json: async () => json } as any; }) as any;
    return calls;
  };
  const msg = (to: string, emergency: boolean) => ({ to, title: 'CRITICAL ALERT', body: 'b', data: { a: 1 }, emergency });

  it('sends emergency messages on the emergency channel with high priority and time-sensitive level', async () => {
    const calls = mock({ data: [{ status: 'ok', id: 'T1' }] });
    const r = await new ExpoPushProvider().send([msg('ExponentPushToken[abc]', true)]);
    expect(r).toEqual([{ ok: true, ticketId: 'T1' }]);
    expect(calls[0].url).toContain('exp.host/--/api/v2/push/send');
    expect(calls[0].body[0]).toMatchObject({ channelId: 'emergency', priority: 'high', interruptionLevel: 'time-sensitive', sound: 'default' });
  });

  it('uses the default channel for ordinary notifications', async () => {
    const calls = mock({ data: [{ status: 'ok', id: 'T2' }] });
    await new ExpoPushProvider().send([msg('ExpoPushToken[abc]', false)]);
    expect(calls[0].body[0]).toMatchObject({ channelId: 'default', priority: 'default' });
    expect(calls[0].body[0].interruptionLevel).toBeUndefined();
  });

  it('rejects malformed tokens without calling the network, and flags DeviceNotRegistered as permanent', async () => {
    const calls = mock({ data: [{ status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } }] });
    const r = await new ExpoPushProvider().send([msg('not-a-token', true), msg('ExponentPushToken[dead]', true)]);
    expect(r[0]).toMatchObject({ ok: false, permanent: true });
    expect(r[1]).toMatchObject({ ok: false, permanent: true });
    expect(calls).toHaveLength(1); expect(calls[0].body).toHaveLength(1);
  });

  it('treats HTTP failures as retryable (not permanent) for every message in the chunk', async () => {
    mock({}, false, 503);
    const r = await new ExpoPushProvider().send([msg('ExponentPushToken[a]', true), msg('ExponentPushToken[b]', true)]);
    expect(r.every((x) => !x.ok && !x.permanent && /503/.test(x.error!))).toBe(true);
  });

  it('parses receipts', async () => {
    mock({ data: { T1: { status: 'ok' }, T2: { status: 'error', message: 'x', details: { error: 'DeviceNotRegistered' } } } });
    const m = await new ExpoPushProvider().getReceipts(['T1', 'T2', 'T3']);
    expect(m.get('T1')).toEqual({ status: 'ok' }); expect(m.get('T2')).toMatchObject({ status: 'error', permanent: true }); expect(m.has('T3')).toBe(false);
  });
});
