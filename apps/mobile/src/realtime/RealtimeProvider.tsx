import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRootNavigationState, useRouter } from 'expo-router';
import { io, Socket } from 'socket.io-client';
import { refreshSession } from '@/api/client';
import { session } from '@/api/session';
import { useAuth } from '@/auth/AuthProvider';
import { API_URL } from '@/config';

export type Handler = (event: string, payload: any) => void;
interface Ctx { subscribe(h: Handler): () => void; connected: boolean }
const RealtimeCtx = createContext<Ctx>({ subscribe: () => () => undefined, connected: false });

export const DEFAULT_EVENTS = ['incident.created', 'incident.updated', 'emergency.created', 'emergency.updated', 'emergency.resolved', 'emergency.acknowledged', 'notification.new', 'resync'];

/** Which events should pull the user to the full-screen alert. Never while they are in the middle of filing a report. */
export function alertTarget(event: string, payload: any, pathname: string): string | null {
  if ((event !== 'emergency.created' && event !== 'emergency.updated') || !payload?.emergencyId) return null;
  const target = `/emergency/${payload.emergencyId}`;
  if (pathname === target || pathname.startsWith('/emergency/console/') || pathname.startsWith('/report')) return null;
  return target;
}

/**
 * One authenticated Socket.IO connection per signed-in session. Sockets are SIGNALS only: on every (re)connect we emit `resync`
 * so screens re-read authoritative state over REST (the database is the source of truth; missed events never matter).
 * The server closes a socket when its access token expires; we refresh the token and reconnect.
 */
export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { state } = useAuth();
  const router = useRouter();
  const navState = useRootNavigationState();
  const pathname = usePathname();
  const listeners = useRef(new Set<Handler>());
  const path = useRef(pathname); path.current = pathname;
  const ready = useRef(!!navState?.key); ready.current = !!navState?.key;
  const [connected, setConnected] = useState(false);
  const signedIn = state.status === 'signedIn';

  const subscribe = useCallback((h: Handler) => { listeners.current.add(h); return () => { listeners.current.delete(h); }; }, []);

  useEffect(() => {
    if (!signedIn) return;
    let stopped = false; let recovering = false;
    const socket: Socket = io(`${API_URL}/realtime`, {
      transports: ['websocket'], reconnection: true, reconnectionDelay: 1000, reconnectionDelayMax: 15_000,
      auth: (cb) => { session.getAccess().then((t) => cb({ token: t ?? '' })); }, // fresh token on every attempt
    });
    const emit: Handler = (e, p) => listeners.current.forEach((l) => { try { l(e, p); } catch { /* one bad listener must not break the others */ } });

    const recover = async () => {
      if (recovering || stopped) return; recovering = true;
      try { if (await refreshSession()) socket.connect(); }
      catch { setTimeout(() => { recovering = false; recover(); }, 10_000); return; }
      recovering = false;
    };

    socket.on('ready', () => { setConnected(true); emit('resync', {}); });
    socket.on('unauthorized', () => { socket.disconnect(); recover(); });
    socket.on('disconnect', (reason) => { setConnected(false); if (reason === 'io server disconnect') recover(); }); // other reasons auto-reconnect
    socket.onAny((event, payload) => {
      emit(event, payload);
      const target = alertTarget(event, payload, path.current);
      if (target && ready.current) { try { router.push(target as any); } catch { /* navigation not ready */ } }
    });
    return () => { stopped = true; socket.close(); setConnected(false); };
  }, [signedIn, router]);

  const value = useMemo(() => ({ subscribe, connected }), [subscribe, connected]);
  return <RealtimeCtx.Provider value={value}>{children}</RealtimeCtx.Provider>;
}

export const useRealtime = () => useContext(RealtimeCtx);

/** Calls `reload` (debounced) when any of the events arrives, and on every reconnect. */
export function useRealtimeReload(reload: () => unknown, events: string[] = DEFAULT_EVENTS) {
  const { subscribe } = useRealtime();
  const fn = useRef(reload); fn.current = reload;
  const wanted = useRef(events); wanted.current = events;
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = subscribe((e) => { if (!wanted.current.includes(e)) return; clearTimeout(timer); timer = setTimeout(() => { fn.current(); }, 250); });
    return () => { off(); clearTimeout(timer); };
  }, [subscribe]);
}
