import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { api, ApiError, request } from '@/api/client';
import type { CreatedIncident, IncidentCategory, Severity } from '@/api/types';

export interface PendingAttachment { uri: string; name: string; mime: string; kind: 'PHOTO' | 'VIDEO' }
export interface ReportPayload {
  category: IncidentCategory; severity: Severity; description?: string;
  buildingId: string; floorId: string; departmentId: string; zoneId: string; reportedAt: string;
}
export interface QueuedReport {
  key: string;                       // Idempotency-Key: a retry can never create a second incident
  payload: ReportPayload;
  attachments: PendingAttachment[];  // still to upload
  createdAt: string;
  attempts: number;
  state: 'pending' | 'failed';
  lastError?: string;
  incident?: CreatedIncident;        // set once the SERVER has confirmed persistence
  label: string; breadcrumb: string;
}

const KEY = 'sz.queue';
let items: QueuedReport[] = [];
let loaded = false;
let syncing: Promise<SyncResult> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

async function persist() { await AsyncStorage.setItem(KEY, JSON.stringify(items)); emit(); }
export async function loadQueue(): Promise<QueuedReport[]> {
  if (!loaded) { try { const raw = await AsyncStorage.getItem(KEY); items = raw ? JSON.parse(raw) : []; } catch { items = []; } loaded = true; emit(); }
  return items;
}
export const getQueue = () => items;
export const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export async function discard(key: string) { items = items.filter((i) => i.key !== key); await persist(); }
export async function resetQueueForTests() { items = []; loaded = true; await AsyncStorage.removeItem(KEY); emit(); }

export const newKey = () => `szk-${Crypto.randomUUID()}`;

async function upload(incidentId: string, a: PendingAttachment) {
  const form = new FormData();
  form.append('file', { uri: a.uri, name: a.name, type: a.mime } as any);
  await request(`/incidents/${incidentId}/attachments`, { method: 'POST', form, timeoutMs: 60_000 });
}

export type SendOutcome = { kind: 'sent'; incident: CreatedIncident } | { kind: 'offline' } | { kind: 'rejected'; error: ApiError };

/**
 * Sends one queued report. Step 1 creates the incident (idempotent); step 2 uploads attachments one by one.
 * The report counts as submitted only once step 1 has returned from the server.
 */
export async function sendOne(item: QueuedReport): Promise<SendOutcome> {
  try {
    if (!item.incident) {
      item.attempts += 1;
      item.incident = await request<CreatedIncident>('/incidents', { method: 'POST', body: item.payload, headers: { 'Idempotency-Key': item.key } });
      await persist();
    }
    const rest = [...item.attachments];
    for (const a of rest) {
      try { await upload(item.incident.id, a); item.attachments = item.attachments.filter((x) => x.uri !== a.uri); await persist(); }
      catch (e) {
        if (e instanceof ApiError && !e.isNetwork && e.status >= 400 && e.status < 500 && e.status !== 429 && e.status !== 401) {
          item.attachments = item.attachments.filter((x) => x.uri !== a.uri); // the server will never accept this file: drop it, keep the report
          item.lastError = `An attachment was rejected: ${e.message}`; await persist();
        } else throw e;
      }
    }
    return { kind: 'sent', incident: item.incident };
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.isNetwork || e.status >= 500 || e.status === 429) return { kind: 'offline' };
      if (e.status === 401) return { kind: 'offline' }; // session problem is handled by the auth layer; keep the report
      return { kind: 'rejected', error: e };
    }
    return { kind: 'offline' };
  }
}

/** Persist FIRST, then try to send: a crash or lost connection at any moment cannot lose the report. */
export async function submitReport(payload: ReportPayload, attachments: PendingAttachment[], meta: { label: string; breadcrumb: string }) {
  await loadQueue();
  const item: QueuedReport = { key: newKey(), payload, attachments, createdAt: new Date().toISOString(), attempts: 0, state: 'pending', ...meta };
  items = [...items, item]; await persist();
  const out = await sendOne(item);
  if (out.kind === 'sent' && item.attachments.length === 0) { await discard(item.key); }
  else if (out.kind === 'rejected') { await discard(item.key); }
  else await persist();
  return { item, outcome: out };
}

export interface SyncResult { synced: number; failed: number; remaining: number }
export function syncQueue(): Promise<SyncResult> {
  if (syncing) return syncing;
  syncing = (async () => {
    await loadQueue();
    let synced = 0, failed = 0;
    for (const item of [...items].filter((i) => i.state === 'pending')) {
      const out = await sendOne(item);
      if (out.kind === 'sent' && item.attachments.length === 0) { await discard(item.key); synced++; }
      else if (out.kind === 'rejected') { item.state = 'failed'; item.lastError = out.error.message; failed++; await persist(); }
      else if (out.kind === 'offline') break; // still no connection: stop, try again later
      else await persist();
    }
    return { synced, failed, remaining: items.length };
  })().finally(() => { syncing = null; });
  return syncing;
}
void api;
