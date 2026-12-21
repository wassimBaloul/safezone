/**
 * Public configuration only (EXPO_PUBLIC_* is bundled into the app and visible to anyone): never put secrets here.
 * Android emulator reaches the host machine at http://10.0.2.2:3000; a physical phone needs the host's LAN IP or a deployed URL.
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
export const API_BASE = `${API_URL}/api/v1`;
export const REQUEST_TIMEOUT_MS = 15_000;
