import React from 'react';
import { Text } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { RealtimeProvider, useRealtimeReload } from '@/realtime/RealtimeProvider';
import { session } from '@/api/session';

const mockSockets: any[] = [];
jest.mock('socket.io-client', () => ({
  io: jest.fn((url: string, opts: any) => {
    const handlers: Record<string, Function[]> = {}; let any: Function | null = null;
    const s: any = {
      url, opts, closed: false, connects: 0,
      on: (e: string, fn: Function) => { (handlers[e] ??= []).push(fn); return s; },
      onAny: (fn: Function) => { any = fn; },
      connect: () => { s.connects++; }, disconnect: jest.fn(), close: () => { s.closed = true; },
      fire: (e: string, p?: any) => { (handlers[e] ?? []).forEach((h) => h(p)); if (!['ready', 'unauthorized', 'disconnect'].includes(e)) any?.(e, p); },
    };
    mockSockets.push(s); return s;
  }),
}));
let mockAuth: any = { state: { status: 'signedIn', user: { role: 'WORKER' } } };
jest.mock('@/auth/AuthProvider', () => ({ useAuth: () => mockAuth }));
const mockRefresh = jest.fn();
jest.mock('@/api/client', () => ({ ...jest.requireActual('@/api/client'), refreshSession: (...a: any[]) => mockRefresh(...a) }));
const router = () => (require('expo-router') as any).__router;
const pathname = () => (require('expo-router') as any).usePathname as jest.Mock;

function Probe({ onReload }: { onReload: () => void }) { useRealtimeReload(onReload, ['incident.updated', 'resync']); return <Text>probe</Text>; }

beforeEach(async () => { jest.clearAllMocks(); mockSockets.length = 0; mockAuth = { state: { status: 'signedIn', user: { role: 'WORKER' } } }; pathname().mockReturnValue('/(worker)/home'); await session.setTokens({ accessToken: 'tok-1', refreshToken: 'r' }); jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }); });
afterEach(() => { jest.useRealTimers(); });

describe('Realtime provider', () => {
  it('does not connect while signed out, and connects with the current access token when signed in', async () => {
    mockAuth = { state: { status: 'signedOut' } };
    const { rerender } = await render(<RealtimeProvider><Probe onReload={jest.fn()} /></RealtimeProvider>);
    expect(mockSockets).toHaveLength(0);
    mockAuth = { state: { status: 'signedIn', user: { role: 'WORKER' } } };
    await rerender(<RealtimeProvider><Probe onReload={jest.fn()} /></RealtimeProvider>);
    expect(mockSockets).toHaveLength(1);
    expect(mockSockets[0].url).toMatch(/\/realtime$/);
    const cb = jest.fn(); await act(async () => { mockSockets[0].opts.auth(cb); await Promise.resolve(); await Promise.resolve(); });
    expect(cb).toHaveBeenCalledWith({ token: 'tok-1' });
  });

  it('re-reads server state (resync) on every connect, and reloads on relevant events only (debounced)', async () => {
    const reload = jest.fn();
    await render(<RealtimeProvider><Probe onReload={reload} /></RealtimeProvider>);
    await act(async () => { mockSockets[0].fire('ready'); jest.advanceTimersByTime(300); });
    expect(reload).toHaveBeenCalledTimes(1);
    await act(async () => { mockSockets[0].fire('incident.updated', {}); mockSockets[0].fire('incident.updated', {}); jest.advanceTimersByTime(300); });
    expect(reload).toHaveBeenCalledTimes(2);             // two quick events -> one reload
    await act(async () => { mockSockets[0].fire('emergency.acknowledged', {}); jest.advanceTimersByTime(300); });
    expect(reload).toHaveBeenCalledTimes(2);             // not subscribed to that one
  });

  it('opens the full-screen alert when an emergency arrives', async () => {
    await render(<RealtimeProvider><Probe onReload={jest.fn()} /></RealtimeProvider>);
    await act(async () => { mockSockets[0].fire('emergency.created', { emergencyId: 'em9' }); });
    expect(router().push).toHaveBeenCalledWith('/emergency/em9');
  });

  it('does not yank someone out of the report form', async () => {
    pathname().mockReturnValue('/report/details');
    await render(<RealtimeProvider><Probe onReload={jest.fn()} /></RealtimeProvider>);
    await act(async () => { mockSockets[0].fire('emergency.created', { emergencyId: 'em9' }); });
    expect(router().push).not.toHaveBeenCalled();
  });

  it('refreshes the token and reconnects after the server closes the socket (token expiry)', async () => {
    mockRefresh.mockResolvedValue(true);
    await render(<RealtimeProvider><Probe onReload={jest.fn()} /></RealtimeProvider>);
    await act(async () => { mockSockets[0].fire('disconnect', 'io server disconnect'); await Promise.resolve(); await Promise.resolve(); });
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(mockSockets[0].connects).toBe(1);
  });

  it('does not loop reconnecting when the session is really gone (refresh rejected)', async () => {
    mockRefresh.mockResolvedValue(false);
    await render(<RealtimeProvider><Probe onReload={jest.fn()} /></RealtimeProvider>);
    await act(async () => { mockSockets[0].fire('unauthorized'); await Promise.resolve(); await Promise.resolve(); });
    expect(mockSockets[0].connects).toBe(0);
  });

  it('closes the socket on sign-out', async () => {
    const { rerender } = await render(<RealtimeProvider><Probe onReload={jest.fn()} /></RealtimeProvider>);
    mockAuth = { state: { status: 'signedOut' } };
    await rerender(<RealtimeProvider><Probe onReload={jest.fn()} /></RealtimeProvider>);
    expect(mockSockets[0].closed).toBe(true);
  });
});
