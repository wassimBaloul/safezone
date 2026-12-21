import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../common/audit.service';
import { AuthUser, canAccessBuilding } from '../common/auth-user';
import { CATEGORY_LABEL, incidentReference } from '../common/labels';
import { Prisma } from '../generated/prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { bestDeliveryStatus } from '../push/outbox.worker';
import { RealtimeService, rooms } from '../realtime/realtime.service';

const include = {
  incident: { include: { zone: { include: { building: true, floor: true, department: true } } } },
} satisfies Prisma.EmergencyEventInclude;

@Injectable()
export class EmergenciesService {
  constructor(private prisma: PrismaService, private notifications: NotificationsService, private audit: AuditService, private realtime: RealtimeService) {}

  private canSupervise(u: AuthUser, buildingId: string) { return u.permissions.has('emergency:view') && canAccessBuilding(u, buildingId); }

  private shape(e: any, ackedByMe?: boolean, ackedAt?: Date | null) {
    const z = e.incident.zone;
    return {
      id: e.id, state: e.state, version: e.version, instructions: e.instructions, startedAt: e.startedAt, resolvedAt: e.resolvedAt, allClearMessage: e.allClearMessage,
      incident: { id: e.incidentId, reference: incidentReference(e.incident), category: e.incident.category, categoryLabel: CATEGORY_LABEL[e.incident.category as keyof typeof CATEGORY_LABEL], severity: e.incident.severity },
      location: { building: z.building.name, floor: z.floor.name, department: z.department.name, zone: z.name, buildingId: e.buildingId, breadcrumb: `${z.building.name} • ${z.floor.name} • ${z.department.name} • ${z.name}` },
      ...(ackedByMe === undefined ? {} : { acknowledgedByMe: ackedByMe, acknowledgedAt: ackedAt ?? null }),
    };
  }

  /**
   * Recovery endpoint: the app calls this on launch/reconnect so a missed push or socket event never hides an emergency.
   * A user sees an open emergency if they were targeted by it, or if they supervise that building.
   */
  async active(u: AuthUser) {
    const rows = await this.prisma.emergencyEvent.findMany({
      where: {
        organizationId: u.organizationId, state: { not: 'RESOLVED' },
        OR: [
          { recipients: { some: { userId: u.id } } },
          ...(u.permissions.has('emergency:view') ? [u.allBuildings ? {} : { buildingId: { in: u.buildingIds } }] : []),
        ],
      },
      include: { ...include, acknowledgments: { where: { userId: u.id }, select: { acknowledgedAt: true } } }, orderBy: { startedAt: 'desc' },
    });
    return rows.map((r) => this.shape(r, r.acknowledgments.length > 0, r.acknowledgments[0]?.acknowledgedAt));
  }

  /** Recently resolved emergencies for the user (so the "all clear" screen survives an app restart). */
  async recentlyResolved(u: AuthUser, hours = 24) {
    const rows = await this.prisma.emergencyEvent.findMany({
      where: { organizationId: u.organizationId, state: 'RESOLVED', resolvedAt: { gte: new Date(Date.now() - hours * 3_600_000) }, recipients: { some: { userId: u.id } } },
      include, orderBy: { resolvedAt: 'desc' }, take: 20,
    });
    return rows.map((r) => this.shape(r));
  }

  private async load(u: AuthUser, id: string) {
    const e = await this.prisma.emergencyEvent.findFirst({ where: { id, organizationId: u.organizationId }, include });
    if (!e) throw new NotFoundException();
    const isRecipient = !!(await this.prisma.emergencyRecipient.findUnique({ where: { emergencyEventId_userId: { emergencyEventId: id, userId: u.id } }, select: { id: true } }));
    if (!isRecipient && !this.canSupervise(u, e.buildingId)) throw new NotFoundException();
    return { e, isRecipient };
  }

  async get(u: AuthUser, id: string) {
    const { e } = await this.load(u, id);
    const mine = await this.prisma.emergencyAcknowledgment.findUnique({ where: { emergencyEventId_userId: { emergencyEventId: id, userId: u.id } } });
    const base = { ...this.shape(e, !!mine, mine?.acknowledgedAt), targetedCount: await this.prisma.emergencyRecipient.count({ where: { emergencyEventId: id } }) };
    if (!this.canSupervise(u, e.buildingId)) return base;
    return { ...base, tracking: await this.tracking(id) };
  }

  /** Targeted / delivered / acknowledged are deliberately three separate numbers. */
  async tracking(id: string) {
    const [recipients, acks, deliveries] = await Promise.all([
      this.prisma.emergencyRecipient.findMany({ where: { emergencyEventId: id }, include: { user: { select: { id: true, fullName: true, employeeCode: true } } } }),
      this.prisma.emergencyAcknowledgment.findMany({ where: { emergencyEventId: id } }),
      this.prisma.notificationDelivery.findMany({ where: { notification: { emergencyEventId: id, type: 'EMERGENCY_ALERT' } }, select: { status: true, notification: { select: { userId: true } } } }),
    ]);
    const ackBy = new Map(acks.map((a) => [a.userId, a.acknowledgedAt]));
    const delBy = new Map<string, string[]>();
    for (const d of deliveries) delBy.set(d.notification.userId, [...(delBy.get(d.notification.userId) ?? []), d.status]);
    const people = recipients.map((r) => ({
      userId: r.userId, fullName: r.user.fullName, employeeCode: r.user.employeeCode,
      delivery: bestDeliveryStatus(delBy.get(r.userId) ?? []), acknowledgedAt: ackBy.get(r.userId) ?? null,
    })).sort((a, b) => Number(!!a.acknowledgedAt) - Number(!!b.acknowledgedAt) || a.fullName.localeCompare(b.fullName));
    const count = (s: string) => people.filter((p) => p.delivery === s).length;
    return {
      targeted: people.length, acknowledged: people.filter((p) => p.acknowledgedAt).length,
      delivery: { delivered: count('DELIVERED'), sent: count('SENT'), pending: count('PENDING'), failed: count('FAILED'), noDevice: count('NO_DEVICE') },
      people,
    };
  }

  async acknowledge(u: AuthUser, id: string) {
    const { e } = await this.load(u, id);
    if (e.state === 'RESOLVED') throw new ConflictException('This emergency has already been cleared');
    let fresh = false;
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.emergencyAcknowledgment.findUnique({ where: { emergencyEventId_userId: { emergencyEventId: id, userId: u.id } } });
      if (existing) return; // idempotent: keep the ORIGINAL acknowledgment time
      fresh = true;
      await tx.emergencyAcknowledgment.create({ data: { emergencyEventId: id, userId: u.id } });
      await tx.emergencyEvent.updateMany({ where: { id, state: 'ACTIVE' }, data: { state: 'ACKNOWLEDGED_BY_USERS' } });
      await this.audit.record({ organizationId: u.organizationId, actorId: u.id, action: 'emergency.acknowledged', entityType: 'emergency', entityId: id }, tx);
    });
    if (fresh) this.realtime.emit([rooms.emergencyBuilding(e.buildingId)], 'emergency.acknowledged', { emergencyId: id, buildingId: e.buildingId });
    return this.get(u, id);
  }

  async updateInstructions(u: AuthUser, id: string, instructions: string) {
    const { e } = await this.load(u, id);
    if (!this.canSupervise(u, e.buildingId)) throw new ForbiddenException();
    let to: string[] = [];
    await this.prisma.$transaction(async (tx) => {
      const upd = await tx.emergencyEvent.updateMany({ where: { id, state: { not: 'RESOLVED' } }, data: { instructions, state: 'UPDATED', version: { increment: 1 } } });
      if (upd.count !== 1) throw new ConflictException('This emergency has already been cleared');
      to = await this.fanOut(tx, u, id, e, 'EMERGENCY_UPDATE', 'EMERGENCY UPDATE', instructions, { instructions });
      await this.audit.record({ organizationId: u.organizationId, actorId: u.id, action: 'emergency.instructions_updated', entityType: 'emergency', entityId: id }, tx);
    });
    this.publishEmergency('emergency.updated', e, to, { instructions });
    return this.get(u, id);
  }

  /** The ONLY way an emergency ends. Closing/resolving the incident never calls this. */
  async allClear(u: AuthUser, id: string, message?: string) {
    const { e } = await this.load(u, id);
    if (!this.canSupervise(u, e.buildingId)) throw new ForbiddenException();
    const text = message?.trim() || 'The emergency has been cleared. It is safe to resume normal activity.';
    let to: string[] = [];
    await this.prisma.$transaction(async (tx) => {
      const upd = await tx.emergencyEvent.updateMany({ where: { id, state: { not: 'RESOLVED' } }, data: { state: 'RESOLVED', resolvedAt: new Date(), resolvedBy: u.id, allClearMessage: text } });
      if (upd.count !== 1) throw new ConflictException('This emergency has already been cleared');
      to = await this.fanOut(tx, u, id, e, 'EMERGENCY_ALL_CLEAR', 'ALL CLEAR', text, { allClearMessage: text });
      await this.audit.record({ organizationId: u.organizationId, actorId: u.id, action: 'emergency.all_clear', entityType: 'emergency', entityId: id }, tx);
    });
    this.publishEmergency('emergency.resolved', e, to, { allClearMessage: text });
    return this.get(u, id);
  }

  private publishEmergency(event: string, e: any, recipientIds: string[], extra: Record<string, unknown>) {
    const s = this.shape(e);
    this.realtime.emit([...recipientIds.map(rooms.user), rooms.emergencyBuilding(e.buildingId)], event, { emergencyId: e.id, incidentId: e.incidentId, incidentRef: s.incident.reference, buildingId: e.buildingId, breadcrumb: s.location.breadcrumb, ...extra });
    this.realtime.emit(recipientIds.map(rooms.user), 'notification.new', { emergencyId: e.id });
  }

  private async fanOut(tx: Prisma.TransactionClient, u: AuthUser, id: string, e: any, type: 'EMERGENCY_UPDATE' | 'EMERGENCY_ALL_CLEAR', title: string, body: string, extra: Record<string, unknown>): Promise<string[]> {
    const recipients = (await tx.emergencyRecipient.findMany({ where: { emergencyEventId: id }, select: { userId: true } })).map((r) => r.userId);
    const s = this.shape(e);
    await this.notifications.createFor(tx, {
      organizationId: u.organizationId, userIds: recipients, type, title, body: `${s.incident.categoryLabel} — ${s.location.breadcrumb}\n${body}`,
      incidentId: e.incidentId, emergencyEventId: id,
      data: { incidentRef: s.incident.reference, emergencyEventId: id, incidentId: e.incidentId, breadcrumb: s.location.breadcrumb, ...extra },
    });
    await tx.outboxEvent.create({ data: { organizationId: u.organizationId, type: 'notifications.dispatch', payload: { incidentId: e.incidentId, emergencyEventId: null } } });
    return recipients;
  }
}
