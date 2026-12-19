import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { NotificationType, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface NewNotification {
  organizationId: string;
  userIds: string[];
  type: NotificationType;
  title: string;
  body: string;
  data: Record<string, unknown>;
  incidentId?: string;
  emergencyEventId?: string;
}

@Injectable()
export class NotificationsService {
  constructor(private prisma: PrismaService) {}

  /**
   * Persists one notification per user plus the delivery rows the outbox worker will act on.
   * MUST be called inside the same transaction as the business change (pass `tx`).
   * A user with no active device gets an explicit NO_DEVICE delivery so the gap is visible, not silent.
   */
  async createFor(tx: Prisma.TransactionClient, n: NewNotification) {
    const userIds = [...new Set(n.userIds)];
    if (!userIds.length) return { notificationIds: [] as string[], withDevice: 0, noDevice: 0 };
    const rows = userIds.map((userId) => ({ id: randomUUID(), userId }));
    await tx.notification.createMany({
      data: rows.map((r) => ({
        id: r.id, organizationId: n.organizationId, userId: r.userId, type: n.type, title: n.title, body: n.body,
        data: n.data as Prisma.InputJsonValue, incidentId: n.incidentId, emergencyEventId: n.emergencyEventId,
      })),
    });
    const tokens = await tx.deviceToken.findMany({ where: { userId: { in: userIds }, revokedAt: null }, select: { id: true, userId: true } });
    const byUser = new Map<string, string[]>();
    for (const t of tokens) byUser.set(t.userId, [...(byUser.get(t.userId) ?? []), t.id]);
    const now = new Date();
    const deliveries: Prisma.NotificationDeliveryCreateManyInput[] = [];
    let noDevice = 0;
    for (const r of rows) {
      const toks = byUser.get(r.userId);
      if (!toks?.length) { noDevice++; deliveries.push({ notificationId: r.id, channel: 'PUSH', status: 'NO_DEVICE' }); continue; }
      for (const deviceTokenId of toks) deliveries.push({ notificationId: r.id, deviceTokenId, channel: 'PUSH', status: 'PENDING', nextAttemptAt: now });
    }
    await tx.notificationDelivery.createMany({ data: deliveries });
    return { notificationIds: rows.map((r) => r.id), withDevice: rows.length - noDevice, noDevice };
  }

  listMine(userId: string) {
    return this.prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 100,
      select: { id: true, type: true, title: true, body: true, data: true, incidentId: true, emergencyEventId: true, readAt: true, createdAt: true } });
  }
  unreadCount(userId: string) { return this.prisma.notification.count({ where: { userId, readAt: null } }); }
  markRead(userId: string, id: string) {
    return this.prisma.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt: new Date() } });
  }
  markAllRead(userId: string) { return this.prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } }); }
}
