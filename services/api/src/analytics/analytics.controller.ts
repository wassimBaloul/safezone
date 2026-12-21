import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const PERIODS = { week: 7, month: 30, quarter: 90 } as const;

@Controller('analytics')
@RequirePermissions('analytics:view')
export class AnalyticsController {
  constructor(private prisma: PrismaService) {}

  /** Counts are scoped to the caller's organization AND buildings (an all-buildings role sees the whole organization). */
  @Get('summary')
  async summary(@CurrentUser() u: AuthUser, @Query('period') period = 'month') {
    const days = PERIODS[period as keyof typeof PERIODS];
    if (!days) throw new BadRequestException('period must be week, month or quarter');
    const since = new Date(Date.now() - days * 86_400_000);
    const scope: Prisma.IncidentWhereInput = { organizationId: u.organizationId, ...(u.allBuildings ? {} : { buildingId: { in: u.buildingIds } }) };
    const inPeriod: Prisma.IncidentWhereInput = { ...scope, createdAt: { gte: since } };
    const [total, byStatus, bySeverity, byCategory, activeEmergencies, highPending] = await Promise.all([
      this.prisma.incident.count({ where: inPeriod }),
      this.prisma.incident.groupBy({ by: ['status'], where: inPeriod, _count: { _all: true } }),
      this.prisma.incident.groupBy({ by: ['severity'], where: inPeriod, _count: { _all: true } }),
      this.prisma.incident.groupBy({ by: ['category'], where: inPeriod, _count: { _all: true } }),
      this.prisma.emergencyEvent.count({ where: { organizationId: u.organizationId, state: { not: 'RESOLVED' }, ...(u.allBuildings ? {} : { buildingId: { in: u.buildingIds } }) } }),
      this.prisma.incident.count({ where: { ...scope, status: { in: ['SUBMITTED', 'ACKNOWLEDGED'] }, severity: { in: ['HIGH', 'CRITICAL'] } } }),
    ]);
    const status = Object.fromEntries(byStatus.map((r) => [r.status, r._count._all])) as Record<string, number>;
    const pendingReview = (status.SUBMITTED ?? 0) + (status.ACKNOWLEDGED ?? 0);
    const resolved = status.RESOLVED ?? 0;
    return {
      period, since, totalIncidents: total, pendingReview, highPriorityPending: highPending, resolved,
      resolvedRatePercent: total ? Math.round((resolved / total) * 1000) / 10 : 0, activeEmergencies,
      byStatus: status, bySeverity: Object.fromEntries(bySeverity.map((r) => [r.severity, r._count._all])),
      byCategory: Object.fromEntries(byCategory.map((r) => [r.category, r._count._all])),
    };
  }
}
