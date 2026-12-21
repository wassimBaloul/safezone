import { api, ApiError, setSessionLostHandler } from '@/api/client';
import { session } from '@/api/session';
import { mockFetch, NETWORK } from './helpers';

const store = () => (require('expo-secure-store') as any).__store as Map<string, string>;

beforeEach(async () => { store().clear(); await session.setTokens({ accessToken: 'old-access', refreshToken: 'old-refresh' }); });

describe('API client', () => {
  it('sends the bearer token', async () => {
    const f = mockFetch({ 'GET /auth/me': { json: { id: 'u1' } } });
    await api.get('/auth/me');
    expect(f.calls[0].headers.Authorization).toBe('Bearer old-access');
  });

  it('refreshes once on 401, stores the ROTATED tokens and retries the request', async () => {
    const f = mockFetch({
      'GET /auth/me': (_c: unknown, n: number) => (n === 1 ? { status: 401 } : { json: { id: 'u1' } }),
      'POST /auth/refresh': { json: { accessToken: 'new-access', refreshToken: 'new-refresh' } },
    });
    expect(await api.get('/auth/me')).toEqual({ id: 'u1' });
    expect(f.calls.find((c) => c.url === '/auth/refresh')!.body).toEqual({ refreshToken: 'old-refresh' });
    expect(await session.getAccess()).toBe('new-access');
    expect(await session.getRefresh()).toBe('new-refresh');
    expect(f.calls.filter((c) => c.url === '/auth/me').pop()!.headers.Authorization).toBe('Bearer new-access');
  });

  it('single-flights refresh: parallel 401s must not replay the same rotating refresh token', async () => {
    let refreshed = false;
    const f = mockFetch({
      'GET /a': () => (refreshed ? { json: { ok: 'a' } } : { status: 401 }),
      'GET /b': () => (refreshed ? { json: { ok: 'b' } } : { status: 401 }),
      'GET /c': () => (refreshed ? { json: { ok: 'c' } } : { status: 401 }),
      'POST /auth/refresh': () => { refreshed = true; return { json: { accessToken: 'n', refreshToken: 'r2' } }; },
    });
    const res = await Promise.all([api.get('/a'), api.get('/b'), api.get('/c')]);
    expect(res).toEqual([{ ok: 'a' }, { ok: 'b' }, { ok: 'c' }]);
    expect(f.count('POST /auth/refresh')).toBe(1);
  });

  it('signs the user out when the server rejects the refresh token', async () => {
    const lost = jest.fn(); setSessionLostHandler(lost);
    mockFetch({ 'GET /auth/me': { status: 401 }, 'POST /auth/refresh': { status: 401 } });
    await expect(api.get('/auth/me')).rejects.toMatchObject({ status: 401 });
    expect(lost).toHaveBeenCalled();
    expect(await session.getRefresh()).toBeNull();
  });

  it('keeps the session when the refresh fails only because the network is down', async () => {
    const lost = jest.fn(); setSessionLostHandler(lost);
    mockFetch({ 'GET /auth/me': { status: 401 }, 'POST /auth/refresh': NETWORK });
    await expect(api.get('/auth/me')).rejects.toMatchObject({ isNetwork: true });
    expect(lost).not.toHaveBeenCalled();
    expect(await session.getRefresh()).toBe('old-refresh');
  });

  it('turns connectivity failures into ApiError(status 0)', async () => {
    mockFetch({ 'GET /x': NETWORK });
    const e: any = await api.get('/x').catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ApiError); expect(e.isNetwork).toBe(true);
  });

  it('surfaces server validation messages', async () => {
    mockFetch({ 'POST /x': { status: 400, json: { message: 'Validation failed', issues: [{ path: 'a', message: 'bad' }] } } });
    const e: any = await api.post('/x', {}).catch((x: unknown) => x);
    expect(e).toMatchObject({ status: 400, message: 'Validation failed', issues: [{ path: 'a', message: 'bad' }] });
  });

  it('does not attach tokens or refresh for unauthenticated calls (login)', async () => {
    const f = mockFetch({ 'POST /auth/login': { status: 401, json: { message: 'Invalid credentials' } } });
    await expect(api.post('/auth/login', {}, { auth: false })).rejects.toMatchObject({ status: 401 });
    expect(f.calls[0].headers.Authorization).toBeUndefined();
    expect(f.count('POST /auth/refresh')).toBe(0);
  });
});
