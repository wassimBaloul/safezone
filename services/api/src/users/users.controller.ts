import { BadRequestException, Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch } from '@nestjs/common';
import { z } from 'zod';
import { AuditService } from '../common/audit.service';
import { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';

const activeBody = z.object({ isActive: z.boolean() });

@Controller('users')
@RequirePermissions('user:manage')
export class UsersController {
  constructor(private prisma: PrismaService, private audit: AuditService, private realtime: RealtimeService) {}

  @Get()
  async list(@CurrentUser() me: AuthUser) {
    const users = await this.prisma.user.findMany({
      where: { organizationId: me.organizationId },
      include: { role: true, assignments: true },
      orderBy: { fullName: 'asc' },
    });
    return users.map((u) => ({ id: u.id, employeeCode: u.employeeCode, fullName: u.fullName, email: u.email, role: u.role.key, isActive: u.isActive, buildingIds: u.assignments.map((a) => a.buildingId), allBuildings: u.allBuildings }));
  }

  @Patch(':id/active')
  async setActive(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(activeBody)) b: z.infer<typeof activeBody>) {
    if (id === me.id && !b.isActive) throw new BadRequestException('You cannot deactivate your own account');
    // Scoped lookup: another organization's user is indistinguishable from a missing one (no IDOR / no enumeration).
    const target = await this.prisma.user.findFirst({ where: { id, organizationId: me.organizationId } });
    if (!target) throw new NotFoundException();
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { isActive: b.isActive } });
      if (!b.isActive) await tx.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.audit.record({ organizationId: me.organizationId, actorId: me.id, action: b.isActive ? 'user.activated' : 'user.deactivated', entityType: 'user', entityId: id }, tx);
    });
    if (!b.isActive) this.realtime.disconnectUser(id);
    return { id, isActive: b.isActive };
  }
}
