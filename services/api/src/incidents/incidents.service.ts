import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../common/audit.service';
import { AuthUser, canAccessBuilding } from '../common/auth-user';
import { CATEGORY_LABEL, incidentReference, SUGGESTED_SEVERITY } from '../common/labels';
import { IncidentCategory, IncidentStatus, Prisma, Severity } from '../generated/prisma/client';
import { LocationsService } from '../locations/locations.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService, rooms } from '../realtime/realtime.service';

export const DEFAULT_EMERGENCY_INSTRUCTIONS =
  "Follow the site's emergency instructions and move away from the affected area immediately. Proceed to the nearest assembly point.";

const TRANSITIONS: Record<IncidentStatus, IncidentStatus[]> = {
  SUBMITTED: ['ACKNOWLEDGED', 'REJECTED'],
  ACKNOWLEDGED: ['UNDER_INVESTIGATION', 'ACTION_IN_PROGRESS', 'RESOLVED', 'REJECTED'],
  UNDER_INVESTIGATION: ['ACTION_IN_PROGRESS', 'RESOLVED', 'REJECTED'],
  ACTION_IN_PROGRESS: ['UNDER_INVESTIGATION', 'RESOLVED'],
  RESOLVED: [],
  REJECTED: [],
};

export interface CreateIncidentInput {
  category: IncidentCategory; severity: Severity; description?: string;
  buildingId: string; floorId: string; departmentId: string; zoneId: string; reportedAt?: Date;
}

const listInclude = {
  reporter: { select: { id: true, fullName: true, employeeCode: true } },
  zone: { include: { building: true, floor: true, department: true } },
} satisfies Prisma.IncidentInclude;

@Injectable()
export class IncidentsService {
  constructor(private prisma: PrismaService, private locations: LocationsService, private notifications: NotificationsService, private audit: AuditService, private realtime: RealtimeService) {}

  /** Response teams a manager can assign. Organization-scoped. */
  listTeams(user: AuthUser) { return this.prisma.responseTeam.findMany({ where: { organizationId: user.organizationId }, select: { id: true, name: true }, orderBy: { name: 'asc' } }); }

  suggestSeverity(category: IncidentCategory) { return { category, suggested: SUGGESTED_SEVERITY[category], note: 'Suggestion only; the reporter decides.' }; }

  // ---------------------------------------------------------------- create
  async create(user: AuthUser, idempotencyKey: string, dto: CreateIncidentInput) {
    const replay = await this.findByKey(user.id, idempotencyKey);
    if (replay) return { created: false, incident: await this.summary(replay.id) };

    const loc = await this.locations.validate(user, dto);
    if (!dto.description?.trim() && dto.severity !== 'CRITICAL') throw new BadRequestException('Description is required unless the incident is CRITICAL');

    const alerted: string[] = []; const notified: string[] = []; let emergencyIdOut: string | undefined;
    try {
      const id = await this.prisma.$transaction(async (tx) => {
        const incident = await tx.incident.create({
          data: {
            organizationId: user.organizationId, reporterId: user.id, category: dto.category, severity: dto.severity,
            suggestedSeverity: SUGGESTED_SEVERITY[dto.category], description: dto.description?.trim() || null,
            buildingId: dto.buildingId, floorId: dto.floorId, departmentId: dto.departmentId, zoneId: dto.zoneId,
            idempotencyKey, reportedAt: dto.reportedAt ?? null,
          },
        });
        await tx.incidentHistory.create({ data: { incidentId: incident.id, previousStatus: null, newStatus: 'SUBMITTED', changedBy: user.id, comment: `Submitted as ${dto.severity}` } });

        const ref = incidentReference(incident);
        const common = { organizationId: user.organizationId, incidentId: incident.id };
        const data = {
          incidentRef: ref, incidentId: incident.id, category: dto.category, categoryLabel: CATEGORY_LABEL[dto.category], severity: dto.severity,
          building: loc.building.name, floor: loc.floor.name, department: loc.department.name, zone: loc.zone.name, breadcrumb: loc.breadcrumb,
          occurredAt: incident.createdAt.toISOString(),
        };

        const staff = await this.staffIds(tx, user.organizationId, dto.severity === 'LOW' ? ['ADMIN'] : ['ADMIN', 'SAFETY_MANAGER']);
        let emergencyId: string | undefined;
        let staffRecipients = staff.filter((s) => s !== user.id);

        if (dto.severity === 'CRITICAL') {
          // No approval step: the emergency exists the moment the incident does, in the same transaction.
          const buildingUsers = await this.buildingUserIds(tx, user.organizationId, dto.buildingId);
          const emergency = await tx.emergencyEvent.create({
            data: { organizationId: user.organizationId, incidentId: incident.id, buildingId: dto.buildingId, instructions: DEFAULT_EMERGENCY_INSTRUCTIONS },
          });
          emergencyId = emergency.id; emergencyIdOut = emergency.id; alerted.push(...buildingUsers);
          await tx.emergencyRecipient.createMany({ data: buildingUsers.map((userId) => ({ emergencyEventId: emergency.id, userId })) });
          await this.notifications.createFor(tx, {
            ...common, emergencyEventId: emergency.id, userIds: buildingUsers, type: 'EMERGENCY_ALERT',
            title: 'CRITICAL ALERT', body: `${CATEGORY_LABEL[dto.category]} — ${loc.breadcrumb}`,
            data: { ...data, emergencyEventId: emergency.id, instructions: emergency.instructions },
          });
          staffRecipients = staffRecipients.filter((s) => !buildingUsers.includes(s)); // already alerted as emergency recipients
        }
        notified.push(...alerted, ...staffRecipients);

        await this.notifications.createFor(tx, {
          ...common, userIds: staffRecipients, type: 'INCIDENT_NEW',
          title: `${dto.severity} incident: ${CATEGORY_LABEL[dto.category]}`, body: `${ref} • ${loc.breadcrumb}`, data,
        });
        await tx.outboxEvent.create({
          data: { organizationId: user.organizationId, type: emergencyId ? 'emergency.dispatch' : 'notifications.dispatch', payload: { incidentId: incident.id, emergencyEventId: emergencyId ?? null } },
        });
        await this.audit.record({ organizationId: user.organizationId, actorId: user.id, action: 'incident.created', entityType: 'incident', entityId: incident.id, metadata: { severity: dto.severity, category: dto.category, suggested: SUGGESTED_SEVERITY[dto.category], emergencyEventId: emergencyId ?? null } }, tx);
        return incident.id;
      });
      const summary = await this.summary(id);
      this.publishIncident(user.organizationId, 'incident.created', summary, [user.id]);
      if (emergencyIdOut) {
        this.realtime.emit([...alerted.map(rooms.user), rooms.emergencyBuilding(dto.buildingId)], 'emergency.created', {
          emergencyId: emergencyIdOut, incidentId: id, incidentRef: summary.reference, buildingId: dto.buildingId,
          categoryLabel: summary.categoryLabel, breadcrumb: summary.location.breadcrumb, instructions: DEFAULT_EMERGENCY_INSTRUCTIONS,
        });
      }
      this.realtime.emit(notified.map(rooms.user), 'notification.new', { incidentId: id });
      return { created: true, incident: summary };
    } catch (e: any) {
      if (e?.code === 'P2002') { // lost a race with a concurrent retry of the same submission
        const again = await this.findByKey(user.id, idempotencyKey);
        if (again) return { created: false, incident: await this.summary(again.id) };
      }
      throw e;
    }
  }

  /** Signals only (ids/status/severity): details are fetched over REST where scope is enforced again. */
  private publishIncident(orgId: string, event: string, i: { id: string; reference: string; severity: Severity; status: IncidentStatus; location: { buildingId: string } }, extraUsers: string[] = []) {
    this.realtime.emit([rooms.incidentsOrg(orgId), rooms.incidentsBuilding(i.location.buildingId), ...extraUsers.map(rooms.user)], event, {
      incidentId: i.id, reference: i.reference, severity: i.severity, status: i.status, buildingId: i.location.buildingId,
    });
  }

  private findByKey(reporterId: string, key: string) {
    return this.prisma.incident.findUnique({ where: { reporterId_idempotencyKey: { reporterId, idempotencyKey: key } }, select: { id: true } });
  }
  private async staffIds(tx: Prisma.TransactionClient, organizationId: string, roles: ('ADMIN' | 'SAFETY_MANAGER')[]) {
    return (await tx.user.findMany({ where: { organizationId, isActive: true, role: { key: { in: roles } } }, select: { id: true } })).map((u) => u.id);
  }
  /** Every ACTIVE user assigned to the building (or covering all buildings) in the SAME organization. Nobody else. */
  private async buildingUserIds(tx: Prisma.TransactionClient, organizationId: string, buildingId: string) {
    const users = await tx.user.findMany({
      where: { organizationId, isActive: true, OR: [{ allBuildings: true }, { assignments: { some: { buildingId } } }] }, select: { id: true },
    });
    return users.map((u) => u.id);
  }

  // ----------------------------------------------------------------- read
  private scope(user: AuthUser): Prisma.IncidentWhereInput {
    const base = { organizationId: user.organizationId };
    if (user.permissions.has('incident:read:all')) return base;
    const or: Prisma.IncidentWhereInput[] = [{ reporterId: user.id }];
    if (user.permissions.has('incident:read:building')) or.push(user.allBuildings ? {} : { buildingId: { in: user.buildingIds } });
    return { ...base, OR: or };
  }

  async list(user: AuthUser, q: { severity?: Severity; status?: IncidentStatus; buildingId?: string; search?: string; page: number; pageSize: number }, mineOnly = false) {
    if (!mineOnly && !user.permissions.has('incident:read:all') && !user.permissions.has('incident:read:building')) throw new ForbiddenException();
    const where: Prisma.IncidentWhereInput = {
      AND: [
        mineOnly ? { organizationId: user.organizationId, reporterId: user.id } : this.scope(user),
        q.severity ? { severity: q.severity } : {}, q.status ? { status: q.status } : {}, q.buildingId ? { buildingId: q.buildingId } : {},
        q.search ? { OR: [{ description: { contains: q.search, mode: 'insensitive' } }] } : {},
      ],
    };
    const [total, rows, open] = await Promise.all([
      this.prisma.incident.count({ where }),
      this.prisma.incident.findMany({ where, include: listInclude, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.incident.count({ where: { AND: [where, { status: { notIn: ['RESOLVED', 'REJECTED'] } }] } }),
    ]);
    return { total, open, page: q.page, pageSize: q.pageSize, items: rows.map((r) => this.shape(r)) };
  }

  /** True when the caller may read this incident (own, building-scoped or org-wide, always within their organization). */
  async canRead(user: AuthUser, id: string): Promise<boolean> {
    return !!(await this.prisma.incident.findFirst({ where: { AND: [{ id }, this.scope(user)] }, select: { id: true } }));
  }

  async get(user: AuthUser, id: string) {
    const row = await this.prisma.incident.findFirst({
      where: { AND: [{ id }, this.scope(user)] },
      include: {
        ...listInclude,
        attachments: { select: { id: true, kind: true, mimeType: true, sizeBytes: true, originalName: true, createdAt: true } },
        history: { orderBy: { createdAt: 'asc' } },
        notes: { orderBy: { createdAt: 'asc' } },
        teams: { include: { team: true } },
        emergency: { select: { id: true, state: true, instructions: true, startedAt: true, resolvedAt: true } },
      },
    });
    if (!row) throw new NotFoundException(); // also covers other organizations and out-of-scope buildings
    const people = await this.prisma.user.findMany({
      where: { id: { in: [...new Set([...row.history.map((h) => h.changedBy), ...row.notes.map((n) => n.authorId)])] }, organizationId: user.organizationId },
      select: { id: true, fullName: true },
    });
    const nameOf = new Map(people.map((p) => [p.id, p.fullName]));
    return { ...this.shape(row),
      history: row.history.map((h) => ({ ...h, changedByName: nameOf.get(h.changedBy) ?? 'Unknown' })),
      notes: row.notes.map((n) => ({ ...n, authorName: nameOf.get(n.authorId) ?? 'Unknown' })), attachments: row.attachments.map((a) => ({ ...a, sizeBytes: Number(a.sizeBytes) })),
      teams: row.teams.map((t) => ({ id: t.team.id, name: t.team.name, assignedAt: t.assignedAt })), emergency: row.emergency, resolutionDetails: row.resolutionDetails };
  }

  private shape(r: any) {
    return {
      id: r.id, reference: incidentReference(r), category: r.category, categoryLabel: CATEGORY_LABEL[r.category as IncidentCategory],
      severity: r.severity, suggestedSeverity: r.suggestedSeverity, status: r.status, description: r.description, createdAt: r.createdAt,
      reporter: r.reporter, location: {
        buildingId: r.zone.buildingId, floorId: r.zone.floorId, departmentId: r.zone.departmentId, zoneId: r.zone.id,
        breadcrumb: `${r.zone.building.name} • ${r.zone.floor.name} • ${r.zone.department.name} • ${r.zone.name}`,
      },
    };
  }

  private async summary(id: string) {
    const r = await this.prisma.incident.findUniqueOrThrow({ where: { id }, include: { ...listInclude, emergency: { select: { id: true, state: true } } } });
    return { ...this.shape(r), emergency: r.emergency };
  }

  // ------------------------------------------------------------- workflow
  /** Incident the caller may MANAGE (not merely read their own). */
  private async manageable(user: AuthUser, id: string) {
    const inc = await this.prisma.incident.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!inc) throw new NotFoundException();
    const okScope = user.permissions.has('incident:read:all') || (user.permissions.has('incident:read:building') && canAccessBuilding(user, inc.buildingId));
    if (!okScope) throw new NotFoundException();
    return inc;
  }

  acknowledge(user: AuthUser, id: string) { return this.changeStatus(user, id, 'ACKNOWLEDGED'); }

  async changeStatus(user: AuthUser, id: string, to: IncidentStatus, comment?: string, resolutionDetails?: string) {
    const inc = await this.manageable(user, id);
    if (!TRANSITIONS[inc.status].includes(to)) throw new ConflictException(`Cannot change status from ${inc.status} to ${to}`);
    if ((to === 'RESOLVED' || to === 'REJECTED') && !user.permissions.has('incident:resolve')) throw new ForbiddenException('Insufficient permissions');
    if (to === 'RESOLVED' && !resolutionDetails?.trim()) throw new BadRequestException('Resolution details are required to resolve an incident');

    await this.prisma.$transaction(async (tx) => {
      // Compare-and-set so two managers cannot both apply a transition from the same state.
      const upd = await tx.incident.updateMany({
        where: { id, status: inc.status },
        data: { status: to, ...(to === 'RESOLVED' || to === 'REJECTED' ? { resolvedAt: new Date() } : {}), ...(to === 'RESOLVED' ? { resolutionDetails: resolutionDetails!.trim() } : {}) },
      });
      if (upd.count !== 1) throw new ConflictException('Incident was changed by someone else; reload and retry');
      await tx.incidentHistory.create({ data: { incidentId: id, previousStatus: inc.status, newStatus: to, changedBy: user.id, comment: comment ?? null } });
      // NOTE: resolving an incident deliberately does NOT resolve its emergency; only an explicit all-clear does.
      if (inc.reporterId !== user.id) {
        await this.notifications.createFor(tx, {
          organizationId: user.organizationId, incidentId: id, userIds: [inc.reporterId], type: 'INCIDENT_STATUS',
          title: `${incidentReference(inc)}: ${to.replace(/_/g, ' ').toLowerCase()}`, body: comment ?? `Status changed to ${to}`, data: { incidentId: id, status: to },
        });
      }
      await this.audit.record({ organizationId: user.organizationId, actorId: user.id, action: 'incident.status_changed', entityType: 'incident', entityId: id, metadata: { from: inc.status, to } }, tx);
    });
    const after = await this.get(user, id);
    this.publishIncident(user.organizationId, 'incident.updated', after, [inc.reporterId]);
    if (inc.reporterId !== user.id) this.realtime.emit([rooms.user(inc.reporterId)], 'notification.new', { incidentId: id });
    return after;
  }

  async assignTeam(user: AuthUser, id: string, teamId: string) {
    await this.manageable(user, id);
    const team = await this.prisma.responseTeam.findFirst({ where: { id: teamId, organizationId: user.organizationId } });
    if (!team) throw new BadRequestException('Unknown response team');
    await this.prisma.teamAssignment.upsert({ where: { incidentId_teamId: { incidentId: id, teamId } }, update: {}, create: { incidentId: id, teamId, assignedBy: user.id } });
    await this.audit.record({ organizationId: user.organizationId, actorId: user.id, action: 'incident.team_assigned', entityType: 'incident', entityId: id, metadata: { teamId } });
    const after = await this.get(user, id);
    this.publishIncident(user.organizationId, 'incident.updated', after);
    return after;
  }

  async addNote(user: AuthUser, id: string, body: string, isCorrectiveAction: boolean) {
    await this.manageable(user, id);
    await this.prisma.incidentNote.create({ data: { incidentId: id, authorId: user.id, body, isCorrectiveAction } });
    await this.audit.record({ organizationId: user.organizationId, actorId: user.id, action: 'incident.note_added', entityType: 'incident', entityId: id, metadata: { isCorrectiveAction } });
    const after = await this.get(user, id);
    this.publishIncident(user.organizationId, 'incident.updated', after);
    return after;
  }
}
