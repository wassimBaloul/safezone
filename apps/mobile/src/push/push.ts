import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { api } from '@/api/client';

/** MUST equal the channelId the API sends for emergency pushes (services/api push.provider.ts). */
export const EMERGENCY_CHANNEL = 'emergency';
export const DEFAULT_CHANNEL = 'default';
const TOKEN_KEY = 'sz.pushToken';

export type PushStatus = 'unknown' | 'registered' | 'denied' | 'no-device' | 'expo-go' | 'no-project' | 'error';
export interface PushResult { status: PushStatus; token?: string; detail?: string }

export function configureNotificationHandler() {
  // Foreground behavior: still show a banner and play the sound; the realtime layer additionally opens the full-screen alert.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

/**
 * Android only. Channel settings are frozen after first creation (the user owns them afterwards), so the id is permanent:
 * high importance + repeating vibration + lock-screen visible. `bypassDnd` only takes effect if the user grants
 * "Do Not Disturb access"; it cannot be forced.
 */
export async function setupNotificationChannels() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(EMERGENCY_CHANNEL, {
    name: 'Emergency alerts', description: 'Critical building emergencies', importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 600, 300, 600, 300, 600], enableVibrate: true, enableLights: true, lightColor: '#D92D35',
    sound: 'default', lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC, bypassDnd: true,
  });
  await Notifications.setNotificationChannelAsync(DEFAULT_CHANNEL, { name: 'General updates', importance: Notifications.AndroidImportance.DEFAULT });
}

/** Never throws: every failure mode maps to a status the UI can explain. */
export async function registerForPush(): Promise<PushResult> {
  try {
    if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return { status: 'expo-go' };   // Expo Go has no remote push
    if (!Device.isDevice) return { status: 'no-device' };                                                    // simulators/emulators cannot receive push
    await setupNotificationChannels();                                                                       // Android 13+ needs the channel before asking
    let perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) perm = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: true } });
    if (!perm.granted) return { status: 'denied' };
    const projectId = (Constants.expoConfig?.extra as any)?.eas?.projectId ?? (Constants as any).easConfig?.projectId;
    if (!projectId) return { status: 'no-project' };
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await api.post('/devices', { token, platform: Platform.OS === 'ios' ? 'ios' : 'android' });
    await AsyncStorage.setItem(TOKEN_KEY, token);
    return { status: 'registered', token };
  } catch (e: any) {
    return { status: 'error', detail: String(e?.message ?? e).slice(0, 200) };
  }
}

/** Called on sign-out, BEFORE the session is cleared, so the next person on this phone does not receive this user's alerts. */
export async function unregisterDevice() {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (!token) return;
  try { await api.del('/devices', { token }); await AsyncStorage.removeItem(TOKEN_KEY); } catch { /* best effort; the server also moves a token to whoever registers it next */ }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Where a tapped notification should open. Ids are validated: notification data is not trusted blindly. */
export function routeForNotification(data: unknown): string | null {
  const d = (data ?? {}) as Record<string, unknown>;
  if (typeof d.emergencyEventId === 'string' && UUID.test(d.emergencyEventId)) return `/emergency/${d.emergencyEventId}`;
  if (typeof d.incidentId === 'string' && UUID.test(d.incidentId)) return `/incident/${d.incidentId}`;
  return null;
}

export const STATUS_TEXT: Record<PushStatus, { title: string; detail: string }> = {
  unknown: { title: 'Checking…', detail: '' },
  registered: { title: 'Enabled on this device', detail: 'Emergency alerts can reach you even when the app is closed.' },
  denied: { title: 'Turned off in system settings', detail: 'You will NOT receive alerts while the app is closed. Enable notifications for SafeZone in your phone settings.' },
  'no-device': { title: 'Not available on a simulator', detail: 'Push needs a physical phone.' },
  'expo-go': { title: 'Not available in Expo Go', detail: 'Install a SafeZone development build to receive push notifications.' },
  'no-project': { title: 'App not linked to an Expo project', detail: 'Run "eas init" and rebuild (see docs/PUSH_SETUP.md).' },
  error: { title: 'Could not enable push', detail: 'Check your connection and try again.' },
};
