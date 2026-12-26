import React from 'react';
import { Text } from 'react-native';
import { act, render, waitFor } from '@testing-library/react-native';
import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { session } from '@/api/session';
import { mockFetch, NETWORK } from './helpers';
import { workerUser } from './fixtures';

const store = () => (require('expo-secure-store') as any).__store as Map<string, string>;
const mockOrder: string[] = []; let mockRefreshAtUnregister: string | null | undefined;
jest.mock('@/push/push', () => ({ unregisterDevice: jest.fn(async () => { mockOrder.push('unregister'); mockRefreshAtUnregister = (require('expo-secure-store') as any).__store.get('sz.refresh'); }) }));

let api: ReturnType<typeof useAuth>;
function Probe() { api = useAuth(); return <Text testID="s">{api.state.status}</Text>; }
const mount = async () => { const r = await render(<AuthProvider><Probe /></AuthProvider>); return r; };
beforeEach(async () => { store().clear(); mockOrder.length = 0; mockRefreshAtUnregister = undefined; await session.cacheUser(workerUser); });

describe('AuthProvider', () => {
  it('signs out: unregisters this phone for push WHILE the session is still valid, tells the server, then clears local tokens', async () => {
    await session.setTokens({ accessToken: 'a', refreshToken: 'r' });
    mockFetch({ 'GET /auth/me': { json: workerUser }, 'POST /auth/logout': (() => { mockOrder.push('server-logout'); return { status: 204 }; }) as any });
    const { findByText } = await mount(); await findByText('signedIn');
    await act(async () => { await api.logout(); });
    expect(mockOrder).toEqual(['unregister', 'server-logout']);
    expect(mockRefreshAtUnregister).toBe('r');                      // token still present when unregistering
    expect(await session.getRefresh()).toBeNull();
    expect((await findByText('signedOut'))).toBeTruthy();
  });

  it('sign-out always succeeds locally even if the server cannot be reached', async () => {
    await session.setTokens({ accessToken: 'a', refreshToken: 'r' });
    mockFetch({ 'GET /auth/me': { json: workerUser }, 'POST /auth/logout': NETWORK });
    const { findByText } = await mount(); await findByText('signedIn');
    await act(async () => { await api.logout(); });
    expect(await session.getRefresh()).toBeNull(); await findByText('signedOut');
  });

  it('starts signed out without a stored session, and never calls the API', async () => {
    const f = mockFetch({});
    const { findByText } = await mount(); await findByText('signedOut'); expect(f.calls).toHaveLength(0);
  });

  it('offline start keeps the user signed in from the cached profile (reports can still be written and queued)', async () => {
    await session.setTokens({ accessToken: 'a', refreshToken: 'r' });
    mockFetch({ 'GET /auth/me': NETWORK });
    const { findByText } = await mount(); await findByText('signedIn');
    expect(api.state.status === 'signedIn' && api.state.offline).toBe(true);
    expect(api.user?.fullName).toBe('Marcus Vance');
  });

  it('a rejected session (server says 401 and refresh fails) signs the user out', async () => {
    await session.setTokens({ accessToken: 'a', refreshToken: 'r' });
    mockFetch({ 'GET /auth/me': { status: 401 }, 'POST /auth/refresh': { status: 401 } });
    const { findByText } = await mount(); await findByText('signedOut');
  });

  it('can() reflects the permissions the server returned', async () => {
    await session.setTokens({ accessToken: 'a', refreshToken: 'r' });
    mockFetch({ 'GET /auth/me': { json: workerUser } });
    const { findByText } = await mount(); await findByText('signedIn');
    expect(api.can('incident:create')).toBe(true); expect(api.can('user:manage')).toBe(false);
  });
});
void waitFor;
