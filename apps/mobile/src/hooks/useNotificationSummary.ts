import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/api/client';
import type { NotificationItem } from '@/api/types';
import { useRealtimeReload } from '@/realtime/RealtimeProvider';

/** Unread count + items, refreshed on an interval (realtime events will also call `reload`). */
export function useNotificationSummary(intervalMs = 30_000) {
  const [state, setState] = useState<{ unread: number; items: NotificationItem[]; error: Error | null; loading: boolean }>({ unread: 0, items: [], error: null, loading: true });
  const alive = useRef(true);
  const reload = useCallback(async () => {
    try { const r = await api.get<{ unread: number; items: NotificationItem[] }>('/notifications'); if (alive.current) setState({ ...r, error: null, loading: false }); }
    catch (e) { if (alive.current) setState((s) => ({ ...s, error: e as Error, loading: false })); }
  }, []);
  useEffect(() => { alive.current = true; reload(); const t = setInterval(reload, intervalMs); return () => { alive.current = false; clearInterval(t); }; }, [reload, intervalMs]);
  useRealtimeReload(reload, ['notification.new', 'resync']);
  return { ...state, reload };
}
