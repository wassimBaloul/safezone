import { API_BASE, REQUEST_TIMEOUT_MS } from '@/config';
import { session } from './session';
import type { Tokens } from './types';

export class ApiError extends Error {
  constructor(public status: number, message: string, public issues?: { path: string; message: string }[]) { super(message); this.name = 'ApiError'; }
  /** status 0 = the server could not be reached (offline, DNS, timeout). Callers use this to queue instead of fail. */
  get isNetwork() { return this.status === 0; }
}

let onSessionLost: () => void = () => {};
export const setSessionLostHandler = (fn: () => void) => { onSessionLost = fn; };

let refreshing: Promise<boolean> | null = null;

async function rawFetch(path: string, init: RequestInit & { timeoutMs?: number }): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), init.timeoutMs ?? REQUEST_TIMEOUT_MS);
  try {
    return await fetch(`${API_BASE}${path}`, { ...init, signal: ctrl.signal });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection.');
  } finally { clearTimeout(timer); }
}

async function toError(res: Response): Promise<ApiError> {
  let body: any = null;
  try { body = await res.json(); } catch { /* not JSON */ }
  const msg = Array.isArray(body?.message) ? body.message.join(', ') : body?.message;
  return new ApiError(res.status, msg ?? `Request failed (${res.status})`, body?.issues);
}

/**
 * Single-flight refresh. Refresh tokens ROTATE and a replayed token revokes the whole session on the server, so two parallel
 * 401s must never both call /auth/refresh.
 */
export function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      const refreshToken = await session.getRefresh();
      if (!refreshToken) return false;
      const res = await rawFetch('/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }) });
      if (res.status === 401 || res.status === 400) { await session.clear(); return false; } // server says the session is dead
      if (!res.ok) throw await toError(res);
      await session.setTokens((await res.json()) as Tokens);
      return true;
    })().finally(() => { refreshing = null; });
  }
  return refreshing;
}

export interface RequestOptions { method?: string; body?: unknown; form?: FormData; headers?: Record<string, string>; auth?: boolean; timeoutMs?: number }

export async function request<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, form, headers = {}, auth = true, timeoutMs } = opts;
  const send = async () => {
    const h: Record<string, string> = { Accept: 'application/json', ...headers };
    if (body !== undefined) h['Content-Type'] = 'application/json';
    if (auth) { const t = await session.getAccess(); if (t) h.Authorization = `Bearer ${t}`; }
    return rawFetch(path, { method, headers: h, body: form ?? (body !== undefined ? JSON.stringify(body) : undefined), timeoutMs });
  };

  let res = await send();
  if (res.status === 401 && auth) {
    let ok = false;
    try { ok = await refreshSession(); } catch (e) { throw e; } // network trouble while refreshing: surface it, keep the session
    if (!ok) { onSessionLost(); throw new ApiError(401, 'Your session has expired. Please sign in again.'); }
    res = await send();
    if (res.status === 401) { await session.clear(); onSessionLost(); throw new ApiError(401, 'Your session has expired. Please sign in again.'); }
  }
  if (!res.ok) throw await toError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string, o?: RequestOptions) => request<T>(path, { ...o, method: 'GET' }),
  post: <T>(path: string, body?: unknown, o?: RequestOptions) => request<T>(path, { ...o, method: 'POST', body: body ?? {} }),
  patch: <T>(path: string, body?: unknown, o?: RequestOptions) => request<T>(path, { ...o, method: 'PATCH', body: body ?? {} }),
  del: <T>(path: string, body?: unknown, o?: RequestOptions) => request<T>(path, { ...o, method: 'DELETE', body }),
};
