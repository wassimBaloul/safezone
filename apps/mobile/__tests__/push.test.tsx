import React from 'react';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { Platform, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render } from '@testing-library/react-native';
import { DEFAULT_CHANNEL, EMERGENCY_CHANNEL, registerForPush, routeForNotification, setupNotificationChannels, STATUS_TEXT, unregisterDevice } from '@/push/push';
import { PushProvider, usePush } from '@/push/PushProvider';
import { ApiError } from '@/api/client';

const mockN: any = {
  getPermissionsAsync: jest.fn(), requestPermissionsAsync: jest.fn(), getExpoPushTokenAsync: jest.fn(), setNotificationChannelAsync: jest.fn(),
  setNotificationHandler: jest.fn(), addNotificationResponseReceivedListener: jest.fn(), getLastNotificationResponse: jest.fn(),
  AndroidImportance: { MAX: 7, DEFAULT: 3 }, AndroidNotificationVisibility: { PUBLIC: 1 },
};
const mockDevice = { isDevice: true };
const mockConstants: any = { executionEnvironment: 'standalone', expoConfig: { extra: { eas: { projectId: 'proj-1' } } } };
const mockApi = { post: jest.fn(), del: jest.fn() };
let mockAuth: any = { state: { status: 'signedIn', user: {} } };
// Factories run when the module is first imported (before the consts above exist), so read the mock objects lazily.
function mockLazy(get: () => any) { return new Proxy({}, { get: (_t, k) => (k === '__esModule' ? true : get()[k as string]) }); }  // function declaration: hoisted
jest.mock('expo-notifications', () => mockLazy(() => mockN));
jest.mock('expo-device', () => mockLazy(() => mockDevice));
jest.mock('expo-constants', () => ({ __esModule: true, get default() { return mockConstants; }, ExecutionEnvironment: { StoreClient: 'storeClient', Standalone: 'standalone', Bare: 'bare' } }));
jest.mock('@/api/client', () => ({ ...jest.requireActual('@/api/client'), api: { post: (...a: any[]) => mockApi.post(...a), del: (...a: any[]) => mockApi.del(...a) } }));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: () => mockAuth }));
const router = () => (require('expo-router') as any).__router;
const EM = '3f2b8c1e-0a4d-4c55-9d2e-7b1a6e5f4c3d'; const INC = '9a8b7c6d-1111-4222-8333-444455556666';

beforeEach(async () => {
  jest.clearAllMocks(); await AsyncStorage.clear();
  mockDevice.isDevice = true; mockConstants.executionEnvironment = 'standalone'; mockConstants.expoConfig = { extra: { eas: { projectId: 'proj-1' } } };
  mockN.getPermissionsAsync.mockResolvedValue({ granted: true }); mockN.requestPermissionsAsync.mockResolvedValue({ granted: true });
  mockN.getExpoPushTokenAsync.mockResolvedValue({ data: 'ExponentPushToken[abc123]' });
  mockN.addNotificationResponseReceivedListener.mockReturnValue({ remove: jest.fn() }); mockN.getLastNotificationResponse.mockReturnValue(null);
  mockApi.post.mockResolvedValue(undefined); mockApi.del.mockResolvedValue(undefined);
  mockAuth = { state: { status: 'signedIn', user: {} } };
});

describe('registerForPush: every outcome has an honest status and never throws', () => {
  it('Expo Go: no remote push, does not even ask for permission', async () => {
    mockConstants.executionEnvironment = 'storeClient';
    expect((await registerForPush()).status).toBe('expo-go');
    expect(mockN.requestPermissionsAsync).not.toHaveBeenCalled(); expect(mockApi.post).not.toHaveBeenCalled();
  });
  it('simulator / emulator', async () => { mockDevice.isDevice = false; expect((await registerForPush()).status).toBe('no-device'); });
  it('permission denied: tells the user, registers nothing', async () => {
    mockN.getPermissionsAsync.mockResolvedValue({ granted: false }); mockN.requestPermissionsAsync.mockResolvedValue({ granted: false });
    expect((await registerForPush()).status).toBe('denied');
    expect(mockN.getExpoPushTokenAsync).not.toHaveBeenCalled(); expect(mockApi.post).not.toHaveBeenCalled();
  });
  it('missing EAS project id', async () => { mockConstants.expoConfig = { extra: {} }; expect((await registerForPush()).status).toBe('no-project'); });
  it('success: asks only if needed, gets the token, registers it with the API and remembers it', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    mockN.getPermissionsAsync.mockResolvedValue({ granted: false });
    const r = await registerForPush();
    expect(r).toEqual({ status: 'registered', token: 'ExponentPushToken[abc123]' });
    expect(mockN.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(mockN.getExpoPushTokenAsync).toHaveBeenCalledWith({ projectId: 'proj-1' });
    expect(mockApi.post).toHaveBeenCalledWith('/devices', { token: 'ExponentPushToken[abc123]', platform: 'android' });
    expect(await AsyncStorage.getItem('sz.pushToken')).toBe('ExponentPushToken[abc123]');
    // Android 13+: the channel must exist BEFORE the permission prompt
    expect(mockN.setNotificationChannelAsync.mock.invocationCallOrder[0]).toBeLessThan(mockN.requestPermissionsAsync.mock.invocationCallOrder[0]);
  });
  it('already granted: no prompt', async () => { await registerForPush(); expect(mockN.requestPermissionsAsync).not.toHaveBeenCalled(); });
  it('provider/network failure becomes status "error" with detail, not an exception', async () => {
    mockN.getExpoPushTokenAsync.mockRejectedValue(new Error('FCM not configured'));
    expect(await registerForPush()).toMatchObject({ status: 'error', detail: 'FCM not configured' });
    mockN.getExpoPushTokenAsync.mockResolvedValue({ data: 'ExponentPushToken[x]' }); mockApi.post.mockRejectedValue(new ApiError(0, 'net'));
    expect((await registerForPush()).status).toBe('error');
    expect(await AsyncStorage.getItem('sz.pushToken')).toBeNull();      // never remember a token the server does not have
  });
});

describe('Android emergency channel', () => {
  it('is high-importance, vibrates, shows on the lock screen and can request DND bypass', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await setupNotificationChannels();
    const [id, cfg] = mockN.setNotificationChannelAsync.mock.calls.find((c: any[]) => c[0] === EMERGENCY_CHANNEL);
    expect(id).toBe('emergency');
    expect(cfg).toMatchObject({ importance: 7, enableVibrate: true, lockscreenVisibility: 1, bypassDnd: true, sound: 'default' });
    expect(cfg.vibrationPattern.length).toBeGreaterThanOrEqual(5);
    expect(mockN.setNotificationChannelAsync.mock.calls.some((c: any[]) => c[0] === DEFAULT_CHANNEL)).toBe(true);
  });
  it('is skipped on iOS (channels do not exist there)', async () => { jest.replaceProperty(Platform, 'OS', 'ios'); await setupNotificationChannels(); expect(mockN.setNotificationChannelAsync).not.toHaveBeenCalled(); });
  it('uses the SAME channel id the server sends on (otherwise Android would drop the alert into a quiet default channel)', () => {
    const f = join(__dirname, '../../../services/api/src/push/push.provider.ts');
    if (!existsSync(f)) return;
    expect(readFileSync(f, 'utf8')).toContain(`channelId: m.emergency ? '${EMERGENCY_CHANNEL}' : '${DEFAULT_CHANNEL}'`);
  });
});

describe('sign-out', () => {
  it('unregisters this phone\'s token so the next person does not get this user\'s alerts', async () => {
    await registerForPush();
    await unregisterDevice();
    expect(mockApi.del).toHaveBeenCalledWith('/devices', { token: 'ExponentPushToken[abc123]' });
    expect(await AsyncStorage.getItem('sz.pushToken')).toBeNull();
  });
  it('does nothing when nothing was registered, and never blocks sign-out when offline', async () => {
    await unregisterDevice(); expect(mockApi.del).not.toHaveBeenCalled();
    await registerForPush(); mockApi.del.mockRejectedValue(new ApiError(0, 'net'));
    await expect(unregisterDevice()).resolves.toBeUndefined();
  });
});

describe('notification tap routing', () => {
  it('opens the emergency (preferred) or the incident; ignores anything that is not an id', () => {
    expect(routeForNotification({ emergencyEventId: EM, incidentId: INC })).toBe(`/emergency/${EM}`);
    expect(routeForNotification({ incidentId: INC })).toBe(`/incident/${INC}`);
    for (const bad of [{}, null, undefined, { emergencyEventId: '../../admin' }, { incidentId: 'x?y=1' }, { emergencyEventId: 42 }]) expect(routeForNotification(bad)).toBeNull();
  });
  it('every status has an explanation, and "denied" warns that closed-app alerts will not arrive', () => {
    for (const k of ['unknown', 'registered', 'denied', 'no-device', 'expo-go', 'no-project', 'error'] as const) expect(STATUS_TEXT[k].title).toBeTruthy();
    expect(STATUS_TEXT.denied.detail).toMatch(/NOT receive alerts/);
  });
});

function Status() { const { status } = usePush(); return <Text testID="st">{status}</Text>; }
const resp = (id: string, data: any) => ({ notification: { request: { identifier: id, content: { data } } } });
const listener = () => mockN.addNotificationResponseReceivedListener.mock.calls.at(-1)[0] as (r: any) => void;

describe('PushProvider', () => {
  it('registers after sign-in and exposes the status', async () => {
    const { findByTestId } = await render(<PushProvider><Status /></PushProvider>);
    expect((await findByTestId('st')).props.children).toBe('registered');
    expect(mockN.setNotificationHandler).toHaveBeenCalled();
  });
  it('does not register while signed out', async () => {
    mockAuth = { state: { status: 'signedOut' } };
    await render(<PushProvider><Status /></PushProvider>);
    expect(mockN.getExpoPushTokenAsync).not.toHaveBeenCalled();
  });
  it('tapping an alert opens it, once', async () => {
    await render(<PushProvider><Status /></PushProvider>);
    await act(async () => { listener()(resp('n-1', { emergencyEventId: EM })); listener()(resp('n-1', { emergencyEventId: EM })); });
    expect(router().push).toHaveBeenCalledTimes(1); expect(router().push).toHaveBeenCalledWith(`/emergency/${EM}`);
  });
  it('opens the alert that LAUNCHED the app (cold start)', async () => {
    mockN.getLastNotificationResponse.mockReturnValue(resp('n-cold', { emergencyEventId: EM }));
    await render(<PushProvider><Status /></PushProvider>);
    expect(router().push).toHaveBeenCalledWith(`/emergency/${EM}`);
  });
  it('a tap while signed out is remembered and opened after sign-in', async () => {
    mockAuth = { state: { status: 'signedOut' } };
    const ui = () => <PushProvider><Status /></PushProvider>;
    const { rerender } = await render(ui());
    await act(async () => { listener()(resp('n-pending', { incidentId: INC })); });
    expect(router().push).not.toHaveBeenCalled();
    mockAuth = { state: { status: 'signedIn', user: {} } };
    await rerender(ui());
    expect(router().push).toHaveBeenCalledWith(`/incident/${INC}`);
  });
  it('ignores notifications that carry no valid target', async () => {
    await render(<PushProvider><Status /></PushProvider>);
    await act(async () => { listener()(resp('n-x', { emergencyEventId: '../x' })); });
    expect(router().push).not.toHaveBeenCalled();
  });
});
