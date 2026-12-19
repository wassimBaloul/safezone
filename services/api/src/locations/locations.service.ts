import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { AuditService } from '../common/audit.service';
import { AuthUser, canAccessBuilding } from '../common/auth-user';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const QR_PREFIX = 'safezone://zone/';
const newQrToken = () => 'szqr_' + randomBytes(18).toString('base64url');

export interface ResolvedLocation {
  building: { id: string; name: string }; floor: { id: string; name: string };
  department: { id: string; name: string }; zone: { id: string; name: string; code: string };
  breadcrumb: string;
}

@Injectable()
export class LocationsService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  /** Buildings the caller may see, with the full hierarchy. QR tokens are never included here. */
  async tree(user: AuthUser) {
    return this.prisma.building.findMany({
      where: { organizationId: user.organizationId, ...(user.allBuildings ? {} : { id: { in: user.buildingIds } }) },
      orderBy: { code: 'asc' },
      select: {
        id: true, name: true, code: true,
        floors: { orderBy: { level: 'asc' }, select: { id: true, level: true, name: true,
          departments: { orderBy: { name: 'asc' }, select: { id: true, name: true,
            zones: { orderBy: { code: 'asc' }, select: { id: true, name: true, code: true } } } } } },
      },
    });
  }

  async resolveQr(user: AuthUser, raw: string): Promise<ResolvedLocation & { zoneId: string }> {
    const token = raw.startsWith(QR_PREFIX) ? raw.slice(QR_PREFIX.length) : raw;
    const zone = await this.prisma.zone.findUnique({ where: { qrToken: token }, include: { building: true, floor: true, department: true } });
    // Foreign-organization tokens look exactly like unknown tokens.
    if (!zone || zone.organizationId !== user.organizationId) throw new NotFoundException('Unknown QR code');
    if (!canAccessBuilding(user, zone.buildingId)) throw new ForbiddenException('You are not assigned to this building');
    return { zoneId: zone.id, ...this.shape(zone) };
  }

  /** Validates the whole chain against the DB and the caller's building access. */
  async validate(user: AuthUser, loc: { buildingId: string; floorId: string; departmentId: string; zoneId: string }): Promise<ResolvedLocation> {
    const zone = await this.prisma.zone.findFirst({
      where: { id: loc.zoneId, departmentId: loc.departmentId, floorId: loc.floorId, buildingId: loc.buildingId, organizationId: user.organizationId },
      include: { building: true, floor: true, department: true },
    });
    if (!zone) throw new BadRequestException('Invalid location: zone does not belong to the selected department, floor and building');
    if (!canAccessBuilding(user, zone.buildingId)) throw new ForbiddenException('You are not assigned to this building');
    return this.shape(zone);
  }

  private shape(z: any): ResolvedLocation {
    return {
      building: { id: z.building.id, name: z.building.name }, floor: { id: z.floor.id, name: z.floor.name },
      department: { id: z.department.id, name: z.department.name }, zone: { id: z.id, name: z.name, code: z.code },
      breadcrumb: `${z.building.name} • ${z.floor.name} • ${z.department.name} • ${z.name}`,
    };
  }

  // ---------- management (location:manage) ----------
  private async guarded<T>(fn: () => Promise<T>): Promise<T> {
    try { return await fn(); } catch (e: any) {
      if (e?.code === 'P2002') throw new ConflictException('A record with the same unique value already exists');
      throw e;
    }
  }
  private log(user: AuthUser, action: string, entityType: string, entityId: string, metadata: Record<string, unknown> = {}) {
    return this.audit.record({ organizationId: user.organizationId, actorId: user.id, action, entityType, entityId, metadata });
  }

  createBuilding(u: AuthUser, d: { name: string; code: string; address?: string }) {
    return this.guarded(async () => {
      const b = await this.prisma.building.create({ data: { ...d, organizationId: u.organizationId } });
      await this.log(u, 'building.created', 'building', b.id);
      return b;
    });
  }
  async updateBuilding(u: AuthUser, id: string, d: { name?: string; code?: string; address?: string }) {
    await this.own('building', id, u);
    return this.guarded(async () => { const b = await this.prisma.building.update({ where: { id }, data: d }); await this.log(u, 'building.updated', 'building', id); return b; });
  }
  async deleteBuilding(u: AuthUser, id: string) {
    await this.own('building', id, u);
    const [incidents, assigned] = await Promise.all([
      this.prisma.incident.count({ where: { buildingId: id } }),
      this.prisma.employeeAssignment.count({ where: { buildingId: id } }),
    ]);
    if (incidents) throw new ConflictException('Building has incident history and cannot be deleted');
    if (assigned) throw new ConflictException('Unassign employees from this building before deleting it');
    await this.prisma.building.delete({ where: { id } });
    await this.log(u, 'building.deleted', 'building', id);
  }

  async createFloor(u: AuthUser, buildingId: string, d: { level: number; name: string }) {
    await this.own('building', buildingId, u);
    return this.guarded(async () => { const f = await this.prisma.floor.create({ data: { ...d, buildingId, organizationId: u.organizationId } }); await this.log(u, 'floor.created', 'floor', f.id); return f; });
  }
  async updateFloor(u: AuthUser, id: string, d: { level?: number; name?: string }) {
    await this.own('floor', id, u);
    return this.guarded(async () => { const f = await this.prisma.floor.update({ where: { id }, data: d }); await this.log(u, 'floor.updated', 'floor', id); return f; });
  }
  async deleteFloor(u: AuthUser, id: string) {
    await this.own('floor', id, u);
    if (await this.prisma.incident.count({ where: { floorId: id } })) throw new ConflictException('Floor has incident history and cannot be deleted');
    await this.prisma.floor.delete({ where: { id } });
    await this.log(u, 'floor.deleted', 'floor', id);
  }

  async createDepartment(u: AuthUser, floorId: string, d: { name: string }) {
    const floor = await this.own('floor', floorId, u) as { buildingId: string };
    return this.guarded(async () => { const x = await this.prisma.department.create({ data: { name: d.name, floorId, buildingId: floor.buildingId, organizationId: u.organizationId } }); await this.log(u, 'department.created', 'department', x.id); return x; });
  }
  async updateDepartment(u: AuthUser, id: string, d: { name?: string }) {
    await this.own('department', id, u);
    return this.guarded(async () => { const x = await this.prisma.department.update({ where: { id }, data: d }); await this.log(u, 'department.updated', 'department', id); return x; });
  }
  async deleteDepartment(u: AuthUser, id: string) {
    await this.own('department', id, u);
    if (await this.prisma.incident.count({ where: { departmentId: id } })) throw new ConflictException('Department has incident history and cannot be deleted');
    await this.prisma.department.delete({ where: { id } });
    await this.log(u, 'department.deleted', 'department', id);
  }

  async createZone(u: AuthUser, departmentId: string, d: { name: string; code: string }) {
    const dep = await this.own('department', departmentId, u) as { floorId: string; buildingId: string };
    return this.guarded(async () => {
      const z = await this.prisma.zone.create({ data: { ...d, departmentId, floorId: dep.floorId, buildingId: dep.buildingId, organizationId: u.organizationId, qrToken: newQrToken() }, select: { id: true, name: true, code: true } });
      await this.log(u, 'zone.created', 'zone', z.id); return z;
    });
  }
  async updateZone(u: AuthUser, id: string, d: { name?: string; code?: string }) {
    await this.own('zone', id, u);
    return this.guarded(async () => { const z = await this.prisma.zone.update({ where: { id }, data: d, select: { id: true, name: true, code: true } }); await this.log(u, 'zone.updated', 'zone', id); return z; });
  }
  async deleteZone(u: AuthUser, id: string) {
    await this.own('zone', id, u);
    if (await this.prisma.incident.count({ where: { zoneId: id } })) throw new ConflictException('Zone has incident history and cannot be deleted');
    await this.prisma.zone.delete({ where: { id } });
    await this.log(u, 'zone.deleted', 'zone', id);
  }

  async getQr(u: AuthUser, id: string) {
    const z = await this.own('zone', id, u) as { id: string; code: string; name: string; qrToken: string };
    return { zoneId: z.id, code: z.code, name: z.name, payload: QR_PREFIX + z.qrToken };
  }
  /** Invalidates printed QR codes (e.g. a code was copied or a sign was replaced). */
  async rotateQr(u: AuthUser, id: string) {
    await this.own('zone', id, u);
    const z = await this.prisma.zone.update({ where: { id }, data: { qrToken: newQrToken() } });
    await this.log(u, 'zone.qr_rotated', 'zone', id);
    return { zoneId: z.id, code: z.code, name: z.name, payload: QR_PREFIX + z.qrToken };
  }

  /** Organization-scoped lookup; foreign ids are indistinguishable from missing ones. */
  private async own(model: 'building' | 'floor' | 'department' | 'zone', id: string, u: AuthUser) {
    const row = await (this.prisma[model] as any).findFirst({ where: { id, organizationId: u.organizationId } });
    if (!row) throw new NotFoundException();
    return row;
  }
}
