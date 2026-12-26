import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, ApiError, request, setSessionLostHandler } from '@/api/client';
import { session } from '@/api/session';
import { unregisterDevice } from '@/push/push';
import type { RoleKey, Tokens, User } from '@/api/types';

type State = { status: 'loading' } | { status: 'signedOut' } | { status: 'signedIn'; user: User; offline: boolean };

interface AuthApi {
  state: State;
  user: User | null;
  login(identifier: string, password: string): Promise<User>;
  logout(): Promise<void>;
  can(permission: string): boolean;
  refreshProfile(): Promise<void>;
}
const Ctx = createContext<AuthApi | null>(null);

/** Workers get the worker shell; everyone with oversight duties gets the admin console (its tabs are permission-gated). */
export function homeFor(role: RoleKey): '/(worker)/home' | '/(admin)/dashboard' { return role === 'WORKER' ? '/(worker)/home' : '/(admin)/dashboard'; }

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    setSessionLostHandler(() => setState({ status: 'signedOut' }));
    (async () => {
      const refresh = await session.getRefresh();
      if (!refresh) { setState({ status: 'signedOut' }); return; }
      try {
        const user = await api.get<User>('/auth/me');
        await session.cacheUser(user);
        setState({ status: 'signedIn', user, offline: false });
      } catch (e) {
        if (e instanceof ApiError && e.isNetwork) {
          // Offline start: keep the user signed in with the cached profile so reports can still be written and queued.
          const cached = await session.cachedUser();
          setState(cached ? { status: 'signedIn', user: cached, offline: true } : { status: 'signedOut' });
        } else { setState({ status: 'signedOut' }); }
      }
    })();
  }, []);

  const login = useCallback(async (identifier: string, password: string) => {
    const res = await request<{ tokens: Tokens; user: User }>('/auth/login', { method: 'POST', body: { identifier, password }, auth: false });
    await session.setTokens(res.tokens);
    await session.cacheUser(res.user);
    setState({ status: 'signedIn', user: res.user, offline: false });
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    await unregisterDevice(); // while the session is still valid, so this phone stops receiving THIS user's alerts
    const refreshToken = await session.getRefresh();
    if (refreshToken) { try { await request('/auth/logout', { method: 'POST', body: { refreshToken }, auth: false, timeoutMs: 5000 }); } catch { /* best effort: local sign-out must always succeed */ } }
    await session.clear();
    setState({ status: 'signedOut' });
  }, []);

  const refreshProfile = useCallback(async () => {
    const user = await api.get<User>('/auth/me');
    await session.cacheUser(user);
    setState({ status: 'signedIn', user, offline: false });
  }, []);

  const value = useMemo<AuthApi>(() => {
    const user = state.status === 'signedIn' ? state.user : null;
    return { state, user, login, logout, refreshProfile, can: (p) => !!user?.permissions.includes(p) };
  }, [state, login, logout, refreshProfile]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside <AuthProvider>');
  return v;
}
