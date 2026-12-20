import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PUSH_PROVIDER, PushProvider } from './push.provider';

const MAX_DELIVERY_ATTEMPTS = 8;
const MAX_OUTBOX_ATTEMPTS = 10;
const LEASE_SECONDS = 60;
const backoffSeconds = (attempts: number) => Math.min(5 * 2 ** (attempts - 1), 300); // 5s, 10s, 20s ... capped at 5 min
const RANK: Record<string, number> = { DELIVERED: 5, SENT: 4, PENDING: 3, FAILED: 2, NO_DEVICE: 1 };
export const bestDeliveryStatus = (statuses: string[]) => statuses.sort((a, b) => (RANK[b] ?? 0) - (RANK[a] ?? 0))[0] ?? 'NO_DEVICE';

/**
 * Transactional-outbox consumer + delivery retry loop. Safe to run in several API instances:
 * rows are claimed with FOR UPDATE SKIP LOCKED and a lease, so no message is sent twice by concurrent workers.
 * A crashed worker's lease expires and the work is picked up again (at-least-once; a duplicate push is acceptable, a lost alert is not).
 */
@Injectable()
export class OutboxWorker implements OnModuleInit, OnModuleDestroy {
  private log = new Logger('OutboxWorker');
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private prisma: PrismaService, @Inject(PUSH_PROVIDER) private push: PushProvider) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test' || process.env.OUTBOX_WORKER_ENABLED === 'false') return;
    const every = Number(process.env.OUTBOX_POLL_MS ?? 2000);
    this.timer = setInterval(() => { this.runOnce().catch((e) => this.log.error(e)); }, every);
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  /** One full pass. Exposed so tests (and a future admin "retry now") can drive it deterministically. */
  async runOnce() {
    if (this.running && process.env.NODE_ENV !== 'test') return { events: 0, sent: 0, failed: 0, receipts: 0 };
    this.running = true;
    try {
      let events = 0;
      for (const ev of await this.claimEvents()) {
        events++;
        try { await this.handle(ev); } catch (e: any) { await this.failEvent(ev.id, ev.attempts, e); }
      }
      const sweep = await this.processDeliveries(); // retries not tied to a fresh event
      const receipts = await this.checkReceipts();
      return { events, ...sweep, receipts };
    } finally { this.running = false; }
  }

  private async claimEvents() {
    return this.prisma.$queryRaw<{ id: string; type: string; payload: any; attempts: number }[]>(Prisma.sql`
      UPDATE outbox_events SET status = 'PROCESSING', attempts = attempts + 1, available_at = now() + make_interval(secs => ${LEASE_SECONDS})
      WHERE id IN (
        SELECT id FROM outbox_events
        WHERE status IN ('PENDING','FAILED','PROCESSING') AND available_at <= now() AND attempts < ${MAX_OUTBOX_ATTEMPTS}
        ORDER BY available_at LIMIT 10 FOR UPDATE SKIP LOCKED)
      RETURNING id, type, payload, attempts`);
  }

  private async handle(ev: { id: string; type: string; payload: any }) {
    const emergencyId: string | null = ev.payload?.emergencyEventId ?? null;
    if (emergencyId) await this.prisma.emergencyEvent.updateMany({ where: { id: emergencyId, state: 'CREATED' }, data: { state: 'DISPATCHING' } });
    for (let i = 0; i < 50; i++) { const r = await this.processDeliveries(); if (r.claimed === 0) break; }
    if (emergencyId) {
      const pending = await this.prisma.notificationDelivery.count({
        where: { status: 'PENDING', attempts: 0, notification: { emergencyEventId: emergencyId, type: 'EMERGENCY_ALERT' } },
      });
      if (pending > 0) { // another worker holds a lease on some rows: come back shortly instead of declaring the emergency dispatched
        await this.prisma.outboxEvent.update({ where: { id: ev.id }, data: { status: 'PENDING', availableAt: new Date(Date.now() + 5000) } });
        return;
      }
      // "ACTIVE" = every recipient has had at least one delivery attempt (or has no device). It does NOT mean everyone has been reached.
      await this.prisma.emergencyEvent.updateMany({ where: { id: emergencyId, state: 'DISPATCHING' }, data: { state: 'ACTIVE' } });
    }
    await this.prisma.outboxEvent.update({ where: { id: ev.id }, data: { status: 'DONE', processedAt: new Date() } });
  }

  private async failEvent(id: string, attempts: number, e: any) {
    this.log.error(`outbox event ${id} failed (attempt ${attempts}): ${e?.message}`);
    await this.prisma.outboxEvent.update({ where: { id }, data: { status: 'FAILED', lastError: String(e?.message ?? e).slice(0, 500), availableAt: new Date(Date.now() + backoffSeconds(attempts) * 1000) } });
  }

  /** Claims due deliveries (PENDING or FAILED-with-retries-left), sends them, records the outcome of each one. */
  async processDeliveries(limit = 200) {
    const claimed = await this.prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
      UPDATE notification_deliveries SET attempts = attempts + 1, next_attempt_at = now() + make_interval(secs => ${LEASE_SECONDS})
      WHERE id IN (
        SELECT id FROM notification_deliveries
        WHERE status IN ('PENDING','FAILED') AND next_attempt_at IS NOT NULL AND next_attempt_at <= now() AND attempts < ${MAX_DELIVERY_ATTEMPTS}
        ORDER BY next_attempt_at LIMIT ${limit} FOR UPDATE SKIP LOCKED)
      RETURNING id`);
    if (!claimed.length) return { claimed: 0, sent: 0, failed: 0 };

    const rows = await this.prisma.notificationDelivery.findMany({
      where: { id: { in: claimed.map((c) => c.id) } }, include: { notification: true, deviceToken: true },
    });
    const sendable = rows.filter((r) => r.deviceToken && !r.deviceToken.revokedAt);
    const results = await this.push.send(sendable.map((r) => ({
      to: r.deviceToken!.token, title: r.notification.title, body: r.notification.body,
      data: { ...(r.notification.data as object), notificationId: r.notificationId, type: r.notification.type },
      emergency: r.notification.type.startsWith('EMERGENCY_'),
    })));

    let sent = 0, failed = 0;
    const done = new Set<string>();
    for (let i = 0; i < sendable.length; i++) {
      const r = sendable[i]; const res = results[i]; done.add(r.id);
      if (res.ok) {
        sent++;
        await this.prisma.notificationDelivery.update({ where: { id: r.id }, data: { status: 'SENT', sentAt: new Date(), providerTicketId: res.ticketId ?? null, lastError: null, nextAttemptAt: null } });
      } else {
        failed++;
        const giveUp = res.permanent || r.attempts >= MAX_DELIVERY_ATTEMPTS;
        await this.prisma.notificationDelivery.update({ where: { id: r.id }, data: { status: 'FAILED', lastError: (res.error ?? 'unknown').slice(0, 500), nextAttemptAt: giveUp ? null : new Date(Date.now() + backoffSeconds(r.attempts) * 1000) } });
        if (res.permanent && r.deviceTokenId) await this.prisma.deviceToken.update({ where: { id: r.deviceTokenId }, data: { revokedAt: new Date() } });
      }
    }
    for (const r of rows.filter((x) => !done.has(x.id))) { // token revoked/removed since the delivery was planned
      failed++;
      await this.prisma.notificationDelivery.update({ where: { id: r.id }, data: { status: 'FAILED', lastError: 'device token no longer active', nextAttemptAt: null } });
    }
    return { claimed: rows.length, sent, failed };
  }

  /** Provider receipts upgrade SENT -> DELIVERED, or reveal pushes the provider could not deliver. */
  async checkReceipts(delaySeconds = Number(process.env.PUSH_RECEIPT_DELAY_SECONDS ?? 30)) {
    const due = await this.prisma.notificationDelivery.findMany({
      where: { status: 'SENT', providerTicketId: { not: null }, sentAt: { lte: new Date(Date.now() - delaySeconds * 1000) } }, take: 300,
    });
    if (!due.length) return 0;
    const receipts = await this.push.getReceipts(due.map((d) => d.providerTicketId!));
    let n = 0;
    for (const d of due) {
      const rec = receipts.get(d.providerTicketId!);
      if (!rec) continue;
      n++;
      if (rec.status === 'ok') { await this.prisma.notificationDelivery.update({ where: { id: d.id }, data: { status: 'DELIVERED', deliveredAt: new Date() } }); continue; }
      const giveUp = rec.permanent || d.attempts >= MAX_DELIVERY_ATTEMPTS;
      await this.prisma.notificationDelivery.update({ where: { id: d.id }, data: { status: 'FAILED', lastError: (rec.error ?? 'receipt error').slice(0, 500), nextAttemptAt: giveUp ? null : new Date(Date.now() + backoffSeconds(d.attempts) * 1000) } });
      if (rec.permanent && d.deviceTokenId) await this.prisma.deviceToken.update({ where: { id: d.deviceTokenId }, data: { revokedAt: new Date() } });
    }
    return n;
  }
}
