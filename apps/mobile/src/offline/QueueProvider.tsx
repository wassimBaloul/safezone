import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { useAuth } from '@/auth/AuthProvider';
import { discard, getQueue, loadQueue, QueuedReport, subscribe, syncQueue } from './queue';

interface Q { items: QueuedReport[]; syncing: boolean; syncNow(): Promise<void>; discard(key: string): Promise<void> }
const Ctx = createContext<Q>({ items: [], syncing: false, syncNow: async () => {}, discard: async () => {} });

/** Retries pending reports when connectivity returns, when the app comes to the foreground, and every 30 s. */
export function QueueProvider({ children }: { children: React.ReactNode }) {
  const { state } = useAuth();
  const [items, setItems] = useState<QueuedReport[]>([]);
  const [syncing, setSyncing] = useState(false);
  const signedIn = state.status === 'signedIn';

  const syncNow = useCallback(async () => { setSyncing(true); try { await syncQueue(); } finally { setSyncing(false); } }, []);

  useEffect(() => { loadQueue().then((q) => setItems([...q])); return subscribe(() => setItems([...getQueue()])); }, []);
  useEffect(() => {
    if (!signedIn) return;
    syncNow();
    const net = NetInfo.addEventListener((s) => { if (s.isConnected) syncNow(); });
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') syncNow(); });
    const t = setInterval(() => { if (getQueue().some((i) => i.state === 'pending')) syncNow(); }, 30_000);
    return () => { net(); app.remove(); clearInterval(t); };
  }, [signedIn, syncNow]);

  return <Ctx.Provider value={{ items, syncing, syncNow, discard }}>{children}</Ctx.Provider>;
}
export const useQueue = () => useContext(Ctx);
