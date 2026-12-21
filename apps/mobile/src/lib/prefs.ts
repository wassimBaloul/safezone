import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

/**
 * Device-local preferences. They change what THIS APP shows (lists, in-app banners); they do not change what the server
 * sends. Critical emergency alerts are never suppressible.
 */
export interface Prefs { reportStatusUpdates: boolean; safetyAnnouncements: boolean }
const KEY = 'sz.prefs';
export const DEFAULT_PREFS: Prefs = { reportStatusUpdates: true, safetyAnnouncements: true };

export async function loadPrefs(): Promise<Prefs> {
  try { const raw = await AsyncStorage.getItem(KEY); return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS; } catch { return DEFAULT_PREFS; }
}
export function usePrefs() {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  useEffect(() => { loadPrefs().then(setPrefs); }, []);
  const update = useCallback(async (patch: Partial<Prefs>) => {
    const next = { ...prefs, ...patch }; setPrefs(next); await AsyncStorage.setItem(KEY, JSON.stringify(next));
  }, [prefs]);
  return { prefs, update };
}
/** Which notification types the user has chosen to see in the list. Emergency types are always shown. */
export function isVisible(type: string, prefs: Prefs): boolean {
  if (type === 'INCIDENT_STATUS') return prefs.reportStatusUpdates;
  if (type === 'ANNOUNCEMENT') return prefs.safetyAnnouncements;
  return true;
}
