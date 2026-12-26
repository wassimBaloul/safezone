import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import * as Notifications from 'expo-notifications';
import { useRootNavigationState, useRouter } from 'expo-router';
import { useAuth } from '@/auth/AuthProvider';
import { configureNotificationHandler, PushStatus, registerForPush, routeForNotification } from './push';

interface Ctx { status: PushStatus; detail?: string; retry(): Promise<void> }
const PushCtx = createContext<Ctx>({ status: 'unknown', retry: async () => undefined });
export const usePush = () => useContext(PushCtx);

const handled = new Set<string>();   // a cold-start response can be delivered more than once: open each notification once

/** Registers this device for push after sign-in and opens the right screen when a notification is tapped (even from a cold start). */
export function PushProvider({ children }: { children: React.ReactNode }) {
  const { state } = useAuth();
  const router = useRouter();
  const navState = useRootNavigationState();
  const [result, setResult] = useState<{ status: PushStatus; detail?: string }>({ status: 'unknown' });
  const pending = useRef<string | null>(null);
  const signedIn = state.status === 'signedIn';
  const ready = !!navState?.key;

  const register = useCallback(async () => { setResult({ status: 'unknown' }); const r = await registerForPush(); setResult({ status: r.status, detail: r.detail }); }, []);

  useEffect(() => { configureNotificationHandler(); }, []);
  useEffect(() => { if (signedIn) register(); }, [signedIn, register]);

  const open = useCallback((target: string) => {
    if (signedIn && ready) { try { router.push(target as any); } catch { pending.current = target; } } else pending.current = target;   // wait for sign-in / navigation
  }, [signedIn, ready, router]);

  useEffect(() => {
    const onResponse = (resp: Notifications.NotificationResponse) => {
      const id = resp.notification.request.identifier;
      if (handled.has(id)) return;
      const target = routeForNotification(resp.notification.request.content.data);
      if (!target) return;
      handled.add(id); open(target);
    };
    const sub = Notifications.addNotificationResponseReceivedListener(onResponse);
    const last = Notifications.getLastNotificationResponse();
    if (last) onResponse(last);
    return () => sub.remove();
  }, [open]);

  useEffect(() => { if (signedIn && ready && pending.current) { const t = pending.current; pending.current = null; try { router.push(t as any); } catch { pending.current = t; } } }, [signedIn, ready, router]);

  const value = useMemo(() => ({ status: result.status, detail: result.detail, retry: register }), [result, register]);
  return <PushCtx.Provider value={value}>{children}</PushCtx.Provider>;
}
