import { Injectable, Logger } from '@nestjs/common';

export const PUSH_PROVIDER = 'PUSH_PROVIDER';

export interface PushMessage {
  to: string; title: string; body: string; data: Record<string, unknown>;
  emergency: boolean;
}
/** `permanent` = retrying can never help (e.g. the device token is dead). */
export interface PushResult { ok: boolean; ticketId?: string; error?: string; permanent?: boolean }
export interface PushReceipt { status: 'ok' | 'error'; error?: string; permanent?: boolean }

export interface PushProvider {
  send(messages: PushMessage[]): Promise<PushResult[]>;
  getReceipts(ticketIds: string[]): Promise<Map<string, PushReceipt>>;
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';
const EXPO_TOKEN = /^(Exponent|Expo)PushToken\[[^\]\s]+\]$/;
const isDeadToken = (d: any) => d?.error === 'DeviceNotRegistered';

/**
 * Expo Push Service (relays to FCM / APNs), called over plain HTTPS so there is no SDK to bundle.
 * - Android: emergency messages use the dedicated high-importance `emergency` channel; the app creates that channel
 *   (with vibration pattern + sound) at startup. Channel behavior is ultimately controlled by the user's system settings.
 * - iOS: `time-sensitive` interruption level. This does NOT bypass silent mode/Focus like Apple "Critical Alerts" would;
 *   that needs an Apple entitlement (see docs/NOTIFICATIONS.md).
 */
@Injectable()
export class ExpoPushProvider implements PushProvider {
  private log = new Logger('ExpoPush');

  private async post(url: string, body: unknown): Promise<any> {
    const res = await fetch(url, {
      method: 'POST', signal: AbortSignal.timeout(15_000),
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(process.env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}) },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Expo push API HTTP ${res.status}`);
    return res.json();
  }

  async send(messages: PushMessage[]): Promise<PushResult[]> {
    const results: PushResult[] = messages.map(() => ({ ok: false, error: 'not sent' }));
    const valid: { i: number; body: Record<string, unknown> }[] = [];
    messages.forEach((m, i) => {
      if (!EXPO_TOKEN.test(m.to)) { results[i] = { ok: false, error: 'Invalid Expo push token', permanent: true }; return; }
      valid.push({ i, body: {
        to: m.to, title: m.title, body: m.body, data: m.data,
        priority: m.emergency ? 'high' : 'default', sound: 'default', channelId: m.emergency ? 'emergency' : 'default',
        ttl: m.emergency ? 3600 : 86_400, ...(m.emergency ? { interruptionLevel: 'time-sensitive' } : {}),
      } });
    });
    for (let off = 0; off < valid.length; off += 100) {
      const chunk = valid.slice(off, off + 100);
      try {
        const json = await this.post(EXPO_PUSH_URL, chunk.map((c) => c.body));
        const tickets: any[] = json?.data ?? [];
        chunk.forEach((c, k) => {
          const t = tickets[k];
          results[c.i] = t?.status === 'ok' ? { ok: true, ticketId: t.id }
            : { ok: false, error: t?.message ?? 'push rejected', permanent: isDeadToken(t?.details) };
        });
      } catch (e: any) {
        this.log.warn(`push chunk failed: ${e?.message}`);
        for (const c of chunk) results[c.i] = { ok: false, error: String(e?.message ?? e).slice(0, 300) };
      }
    }
    return results;
  }

  async getReceipts(ids: string[]): Promise<Map<string, PushReceipt>> {
    const out = new Map<string, PushReceipt>();
    for (let off = 0; off < ids.length; off += 300) {
      try {
        const json = await this.post(EXPO_RECEIPTS_URL, { ids: ids.slice(off, off + 300) });
        for (const [id, rec] of Object.entries<any>(json?.data ?? {})) {
          out.set(id, rec.status === 'ok' ? { status: 'ok' } : { status: 'error', error: rec.message, permanent: isDeadToken(rec.details) });
        }
      } catch (e: any) { this.log.warn(`receipt fetch failed: ${e?.message}`); }
    }
    return out;
  }
}
